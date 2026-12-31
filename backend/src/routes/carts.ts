import {Router} from 'express';
import {z} from 'zod';
import {prisma} from '../db/prisma.js';
import {optionalAuth, requireAuth, requireRole} from '../middleware/auth.js';
import {runEveningFlashDrop} from '../services/flashClearance.js';

export const DEFAULT_NEARBY_RADIUS_METERS = 2000;

export const FruitKeySchema = z.enum([
  'banana',
  'mango',
  'apple',
  'orange',
  'pomegranate',
  'grapes',
]);

export const NearbyQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  radiusMeters: z.coerce
    .number()
    .int()
    .min(100)
    .max(20000)
    .default(DEFAULT_NEARBY_RADIUS_METERS),
  flashOnly: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
  fruit: FruitKeySchema.optional(),
});

export const PingCartSchema = z.object({
  cartId: z.string().uuid().optional(),
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  isOpen: z.boolean().optional(),
  isFlashDeal: z.boolean().optional(),
});

interface AggregatedListing {
  id: string;
  fruitKey: string;
  name: string;
  pricePerKg: number;
  originalPricePerKg: number | null;
  floorPricePerKg: number;
  maxPricePerKg: number;
  stockKg: number;
  imageUrl: string | null;
}

interface NearbyCartRow {
  id: string;
  vendor_id: string;
  name: string;
  location_label: string;
  latitude: number;
  longitude: number;
  is_open: boolean;
  is_flash_deal: boolean;
  flash_expires_at: Date | null;
  distance_meters: number;
  min_price_per_kg: number | null;
  listing_count: number;
  listings: AggregatedListing[];
}

interface PingedCartRow {
  id: string;
  vendor_id: string;
  name: string;
  location_label: string;
  latitude: number;
  longitude: number;
  is_open: boolean;
  is_flash_deal: boolean;
  updated_at: Date;
}

export const cartsRouter = Router();

/**
 * GET /api/carts/nearby?lat=17.3850&lng=78.4867&radiusMeters=2000&flashOnly=false&fruit=mango
 * Single PostGIS query using the GIST index on carts.location + json_agg for live listings.
 */
cartsRouter.get('/nearby', optionalAuth, async (req, res, next) => {
  try {
    const query = NearbyQuerySchema.parse(req.query);
    const fruitFilter = query.fruit ?? null;

    const rows = await prisma.$queryRaw<NearbyCartRow[]>`
      WITH origin AS (
        SELECT ST_SetSRID(ST_MakePoint(${query.lng}, ${query.lat}), 4326)::geography AS pt
      )
      SELECT
        c.id,
        c.vendor_id,
        c.name,
        c.location_label,
        c.latitude,
        c.longitude,
        c.is_open,
        c.is_flash_deal,
        c.flash_expires_at,
        ROUND(ST_Distance(c.location, o.pt)::numeric, 1)::double precision AS distance_meters,
        MIN(l.price_per_kg)::integer AS min_price_per_kg,
        COUNT(l.id)::integer AS listing_count,
        COALESCE(
          json_agg(
            json_build_object(
              'id', l.id,
              'fruitKey', l.fruit_key,
              'name', l.name,
              'pricePerKg', l.price_per_kg,
              'originalPricePerKg', l.original_price_per_kg,
              'maxPricePerKg', l.max_price_per_kg,
              'stockKg', l.stock_kg::double precision,
              'imageUrl', l.image_url
            )
            ORDER BY l.price_per_kg ASC
          ) FILTER (WHERE l.id IS NOT NULL),
          '[]'::json
        ) AS listings
      FROM carts c
      CROSS JOIN origin o
      LEFT JOIN listings l
        ON l.cart_id = c.id
       AND l.is_available = TRUE
       AND l.stock_kg > 0
      WHERE c.is_open = TRUE
        AND (${query.flashOnly} = FALSE OR c.is_flash_deal = TRUE)
        AND ST_DWithin(c.location, o.pt, ${query.radiusMeters})
        AND (
          ${fruitFilter}::text IS NULL
          OR EXISTS (
            SELECT 1
            FROM listings lf
            WHERE lf.cart_id = c.id
              AND lf.is_available = TRUE
              AND lf.stock_kg > 0
              AND lf.fruit_key::text = ${fruitFilter}::text
          )
        )
      GROUP BY c.id, o.pt
      ORDER BY distance_meters ASC
      LIMIT 50;
    `;

    res.json({
      count: rows.length,
      center: {lat: query.lat, lng: query.lng},
      radiusMeters: query.radiusMeters,
      carts: rows.map((row) => ({
        id: row.id,
        vendorId: row.vendor_id,
        name: row.name,
        locationLabel: row.location_label,
        latitude: row.latitude,
        longitude: row.longitude,
        isOpen: row.is_open,
        isFlashDeal: row.is_flash_deal,
        flashExpiresAt: row.flash_expires_at,
        distanceMeters: row.distance_meters,
        minPricePerKg: row.min_price_per_kg,
        listingCount: row.listing_count,
        listings: row.listings,
      })),
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/carts/ping
 * Updates a vendor's live GPS location (latitude, longitude, PostGIS geography Point) and status.
 */
cartsRouter.post('/ping', requireAuth, requireRole('VENDOR'), async (req, res, next) => {
  try {
    const body = PingCartSchema.parse(req.body);
    const vendorId = req.auth!.userId;

    const target = body.cartId
      ? await prisma.cart.findFirst({
          where: {id: body.cartId, vendorId},
          select: {id: true},
        })
      : await prisma.cart.findFirst({
          where: {vendorId},
          orderBy: {createdAt: 'asc'},
          select: {id: true},
        });

    if (!target) {
      res.status(404).json({
        error: 'CART_NOT_FOUND',
        message: 'No pushcart found for this vendor account.',
      });
      return;
    }

    const updatedRows = await prisma.$queryRaw<PingedCartRow[]>`
      UPDATE carts
      SET
        latitude = ${body.lat},
        longitude = ${body.lng},
        location = ST_SetSRID(ST_MakePoint(${body.lng}, ${body.lat}), 4326)::geography,
        is_open = COALESCE(${body.isOpen ?? null}::boolean, is_open),
        is_flash_deal = COALESCE(${body.isFlashDeal ?? null}::boolean, is_flash_deal),
        updated_at = NOW()
      WHERE id = ${target.id}::uuid
        AND vendor_id = ${vendorId}::uuid
      RETURNING
        id,
        vendor_id,
        name,
        location_label,
        latitude,
        longitude,
        is_open,
        is_flash_deal,
        updated_at;
    `;

    const cart = updatedRows[0];
    res.json({
      ok: true,
      pingedAt: cart.updated_at.toISOString(),
      cart: {
        id: cart.id,
        vendorId: cart.vendor_id,
        name: cart.name,
        locationLabel: cart.location_label,
        latitude: cart.latitude,
        longitude: cart.longitude,
        isOpen: cart.is_open,
        isFlashDeal: cart.is_flash_deal,
        updatedAt: cart.updated_at,
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/carts/flash-drop — Viva Demo Switch!
 * Manually triggers the exact same 7:30 PM auto-clearance price-drop logic as `node-cron`.
 * Enforces `GREATEST(floor_price_per_kg, ROUND(price_per_kg * 0.85))` in SQL.
 */
cartsRouter.post('/flash-drop', requireAuth, requireRole('VENDOR'), async (req, res, next) => {
  try {
    const body = z
      .object({
        scope: z.enum(['mine', 'all']).default('mine'),
        dropPercent: z.coerce.number().int().min(5).max(40).default(15),
      })
      .parse(req.body ?? {});

    const summary = await runEveningFlashDrop({
      vendorId: body.scope === 'mine' ? req.auth!.userId : undefined,
      dropPercent: body.dropPercent,
    });

    res.json({ok: true, ...summary});
  } catch (err) {
    next(err);
  }
});

cartsRouter.get('/mine', requireAuth, requireRole('VENDOR'), async (req, res, next) => {
  try {
    const carts = await prisma.cart.findMany({
      where: {vendorId: req.auth!.userId},
      include: {listings: true},
      orderBy: {createdAt: 'desc'},
    });
    res.json({carts});
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/carts/:id?lat=17.3850&lng=78.4867
 * Single pushcart detail with aggregated live listings and distance from buyer.
 */
cartsRouter.get('/:id', optionalAuth, async (req, res, next) => {
  try {
    const id = req.params.id;
    if (!z.string().uuid().safeParse(id).success) {
      res.status(400).json({error: 'Invalid cart ID.'});
      return;
    }
    const coords = z
      .object({
        lat: z.coerce.number().min(-90).max(90).default(17.385),
        lng: z.coerce.number().min(-180).max(180).default(78.4867),
      })
      .parse(req.query);

    const rows = await prisma.$queryRaw<NearbyCartRow[]>`
      WITH origin AS (
        SELECT ST_SetSRID(ST_MakePoint(${coords.lng}, ${coords.lat}), 4326)::geography AS pt
      )
      SELECT
        c.id,
        c.vendor_id,
        c.name,
        c.location_label,
        c.latitude,
        c.longitude,
        c.is_open,
        c.is_flash_deal,
        c.flash_expires_at,
        ROUND(ST_Distance(c.location, o.pt)::numeric, 1)::double precision AS distance_meters,
        MIN(l.price_per_kg)::integer AS min_price_per_kg,
        COUNT(l.id)::integer AS listing_count,
        COALESCE(
          json_agg(
            json_build_object(
              'id', l.id,
              'fruitKey', l.fruit_key,
              'name', l.name,
              'pricePerKg', l.price_per_kg,
              'originalPricePerKg', l.original_price_per_kg,
              'maxPricePerKg', l.max_price_per_kg,
              'stockKg', l.stock_kg::double precision,
              'imageUrl', l.image_url
            )
            ORDER BY l.price_per_kg ASC
          ) FILTER (WHERE l.id IS NOT NULL),
          '[]'::json
        ) AS listings
      FROM carts c
      CROSS JOIN origin o
      LEFT JOIN listings l
        ON l.cart_id = c.id
       AND l.is_available = TRUE
       AND l.stock_kg > 0
      WHERE c.id = ${id}::uuid
      GROUP BY c.id, o.pt;
    `;

    const row = rows[0];
    if (!row) {
      res.status(404).json({error: 'Pushcart not found.'});
      return;
    }

    res.json({
      cart: {
        id: row.id,
        vendorId: row.vendor_id,
        name: row.name,
        locationLabel: row.location_label,
        latitude: row.latitude,
        longitude: row.longitude,
        isOpen: row.is_open,
        isFlashDeal: row.is_flash_deal,
        flashExpiresAt: row.flash_expires_at,
        distanceMeters: row.distance_meters,
        minPricePerKg: row.min_price_per_kg,
        listingCount: row.listing_count,
        listings: row.listings,
      },
    });
  } catch (err) {
    next(err);
  }
});
