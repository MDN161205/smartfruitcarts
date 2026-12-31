import {Router} from 'express';
import {z} from 'zod';
import {prisma} from '../db/prisma.js';
import {requireAuth, requireRole} from '../middleware/auth.js';

const FruitKeySchema = z.enum([
  'banana',
  'mango',
  'apple',
  'orange',
  'pomegranate',
  'grapes',
]);

const CreateListingSchema = z.object({
  cartId: z.string().uuid().optional(),
  fruitKey: FruitKeySchema,
  name: z.string().trim().min(2).max(120),
  pricePerKg: z.coerce.number().int().positive(),
  originalPricePerKg: z.coerce.number().int().positive().nullable().optional(),
  floorPricePerKg: z.coerce.number().int().positive(),
  maxPricePerKg: z.coerce.number().int().positive(),
  stockKg: z.coerce.number().min(0).max(500),
  imageUrl: z.string().url().max(500).nullable().optional(),
});

const UpdateListingSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  pricePerKg: z.coerce.number().int().positive().optional(),
  originalPricePerKg: z.coerce.number().int().positive().nullable().optional(),
  floorPricePerKg: z.coerce.number().int().positive().optional(),
  maxPricePerKg: z.coerce.number().int().positive().optional(),
  stockKg: z.coerce.number().min(0).max(500).optional(),
  isAvailable: z.boolean().optional(),
});

export const listingsRouter = Router();

listingsRouter.get('/', async (req, res, next) => {
  try {
    const cartId = typeof req.query.cartId === 'string' ? req.query.cartId : undefined;
    if (cartId && !z.string().uuid().safeParse(cartId).success) {
      res.status(400).json({error: 'Invalid cartId UUID.'});
      return;
    }

    const listings = await prisma.listing.findMany({
      where: {
        ...(cartId ? {cartId} : {}),
        isAvailable: true,
      },
      orderBy: [{fruitKey: 'asc'}, {pricePerKg: 'asc'}],
    });

    res.json({
      count: listings.length,
      listings: listings.map((l) => ({
        ...l,
        stockKg: Number(l.stockKg),
      })),
    });
  } catch (err) {
    next(err);
  }
});

listingsRouter.post('/', requireAuth, requireRole('VENDOR'), async (req, res, next) => {
  try {
    const body = CreateListingSchema.parse(req.body);

    if (body.maxPricePerKg < body.floorPricePerKg) {
      res.status(400).json({error: 'maxPricePerKg must be greater than or equal to floorPricePerKg.'});
      return;
    }
    if (body.pricePerKg < body.floorPricePerKg || body.pricePerKg > body.maxPricePerKg) {
      res.status(400).json({
        error: `pricePerKg (₹${body.pricePerKg}) must be between floor (₹${body.floorPricePerKg}) and max (₹${body.maxPricePerKg}).`,
      });
      return;
    }

    const cart = body.cartId
      ? await prisma.cart.findFirst({where: {id: body.cartId, vendorId: req.auth!.userId}})
      : await prisma.cart.findFirst({
          where: {vendorId: req.auth!.userId},
          orderBy: {createdAt: 'asc'},
        });

    if (!cart) {
      res.status(404).json({error: 'Pushcart not found for this vendor.'});
      return;
    }

    const listing = await prisma.listing.upsert({
      where: {
        uq_listings_cart_fruit: {
          cartId: cart.id,
          fruitKey: body.fruitKey,
        },
      },
      update: {
        name: body.name,
        pricePerKg: body.pricePerKg,
        originalPricePerKg: body.originalPricePerKg ?? null,
        floorPricePerKg: body.floorPricePerKg,
        maxPricePerKg: body.maxPricePerKg,
        stockKg: body.stockKg,
        imageUrl: body.imageUrl ?? null,
        isAvailable: body.stockKg > 0,
      },
      create: {
        cartId: cart.id,
        fruitKey: body.fruitKey,
        name: body.name,
        pricePerKg: body.pricePerKg,
        originalPricePerKg: body.originalPricePerKg ?? null,
        floorPricePerKg: body.floorPricePerKg,
        maxPricePerKg: body.maxPricePerKg,
        stockKg: body.stockKg,
        imageUrl: body.imageUrl ?? null,
        isAvailable: body.stockKg > 0,
      },
    });

    res.status(201).json({
      listing: {...listing, stockKg: Number(listing.stockKg)},
    });
  } catch (err) {
    next(err);
  }
});

listingsRouter.patch('/:id', requireAuth, requireRole('VENDOR'), async (req, res, next) => {
  try {
    const id = req.params.id;
    if (!z.string().uuid().safeParse(id).success) {
      res.status(400).json({error: 'Invalid listing ID.'});
      return;
    }

    const body = UpdateListingSchema.parse(req.body);

    const existing = await prisma.listing.findUnique({
      where: {id},
      include: {cart: {select: {vendorId: true}}},
    });

    if (!existing) {
      res.status(404).json({error: 'Listing not found.'});
      return;
    }
    if (existing.cart.vendorId !== req.auth!.userId) {
      res.status(403).json({error: 'You do not own this pushcart listing.'});
      return;
    }

    const nextFloor = body.floorPricePerKg ?? existing.floorPricePerKg;
    const nextMax = body.maxPricePerKg ?? existing.maxPricePerKg;
    const nextPrice = body.pricePerKg ?? existing.pricePerKg;

    if (nextPrice < nextFloor) {
      res.status(400).json({
        error: `Price (₹${nextPrice}/kg) cannot drop below the vendor floor price (₹${nextFloor}/kg).`,
      });
      return;
    }
    if (nextPrice > nextMax) {
      res.status(400).json({
        error: `Price (₹${nextPrice}/kg) exceeds the configured maximum price (₹${nextMax}/kg).`,
      });
      return;
    }

    const nextStock = body.stockKg ?? Number(existing.stockKg);
    const updated = await prisma.listing.update({
      where: {id},
      data: {
        ...(body.name !== undefined ? {name: body.name} : {}),
        pricePerKg: nextPrice,
        ...(body.originalPricePerKg !== undefined
          ? {originalPricePerKg: body.originalPricePerKg}
          : {}),
        floorPricePerKg: nextFloor,
        maxPricePerKg: nextMax,
        stockKg: nextStock,
        isAvailable: body.isAvailable ?? nextStock > 0,
      },
    });

    res.json({
      listing: {...updated, stockKg: Number(updated.stockKg)},
    });
  } catch (err) {
    next(err);
  }
});

listingsRouter.delete('/:id', requireAuth, requireRole('VENDOR'), async (req, res, next) => {
  try {
    const id = req.params.id;
    if (!z.string().uuid().safeParse(id).success) {
      res.status(400).json({error: 'Invalid listing ID.'});
      return;
    }

    const existing = await prisma.listing.findUnique({
      where: {id},
      include: {cart: {select: {vendorId: true}}},
    });
    if (!existing) {
      res.status(404).json({error: 'Listing not found.'});
      return;
    }
    if (existing.cart.vendorId !== req.auth!.userId) {
      res.status(403).json({error: 'You do not own this pushcart listing.'});
      return;
    }

    await prisma.listing.delete({where: {id}});
    res.json({ok: true, deletedId: id});
  } catch (err) {
    next(err);
  }
});
