import crypto from 'node:crypto';
import {Router} from 'express';
import {z} from 'zod';
import {prisma} from '../db/prisma.js';
import {requireAuth, requireRole} from '../middleware/auth.js';

export const OFFER_EXPIRY_MINUTES = 5;
export const RESERVATION_EXPIRY_MINUTES = 15;

export const CreateOfferSchema = z.object({
  listingId: z.string().uuid(),
  qtyKg: z.coerce.number().positive().max(100),
  offeredPricePerKg: z.coerce.number().int().positive(),
});

function generatePickupOtp(): string {
  return String(crypto.randomInt(1000, 10000));
}

export const offersRouter = Router();

/**
 * POST /api/offers — Buyer submits a 1-tap bargain offer (5-minute expiry window).
 */
offersRouter.post('/', requireAuth, requireRole('BUYER'), async (req, res, next) => {
  try {
    const body = CreateOfferSchema.parse(req.body);
    const listing = await prisma.listing.findUnique({
      where: {id: body.listingId},
      include: {cart: {select: {id: true, isOpen: true, name: true}}},
    });

    if (!listing || !listing.isAvailable || !listing.cart.isOpen) {
      res.status(404).json({error: 'Listing or pushcart is currently unavailable.'});
      return;
    }
    if (Number(listing.stockKg) < body.qtyKg) {
      res.status(409).json({
        error: `Only ${Number(listing.stockKg)} kg remaining in stock.`,
      });
      return;
    }

    const expiresAt = new Date(Date.now() + OFFER_EXPIRY_MINUTES * 60 * 1000);
    const offer = await prisma.bargainOffer.create({
      data: {
        cartId: listing.cartId,
        listingId: listing.id,
        buyerId: req.auth!.userId,
        qtyKg: body.qtyKg,
        listedPricePerKg: listing.pricePerKg,
        offeredPricePerKg: body.offeredPricePerKg,
        status: 'PENDING',
        expiresAt,
      },
      include: {
        listing: {select: {name: true, fruitKey: true}},
        cart: {select: {name: true}},
      },
    });

    res.status(201).json({
      offer: {...offer, qtyKg: Number(offer.qtyKg)},
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/offers/incoming — Vendor views pending non-expired offers for their pushcarts.
 */
offersRouter.get('/incoming', requireAuth, requireRole('VENDOR'), async (req, res, next) => {
  try {
    const offers = await prisma.bargainOffer.findMany({
      where: {
        cart: {vendorId: req.auth!.userId},
        status: 'PENDING',
        expiresAt: {gt: new Date()},
      },
      include: {
        listing: {select: {name: true, fruitKey: true, stockKg: true}},
        cart: {select: {name: true}},
      },
      orderBy: {createdAt: 'desc'},
    });

    res.json({
      count: offers.length,
      offers: offers.map((o) => ({
        ...o,
        qtyKg: Number(o.qtyKg),
        listing: {...o.listing, stockKg: Number(o.listing.stockKg)},
      })),
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/offers/mine — Buyer views their recent offers.
 */
offersRouter.get('/mine', requireAuth, requireRole('BUYER'), async (req, res, next) => {
  try {
    const offers = await prisma.bargainOffer.findMany({
      where: {buyerId: req.auth!.userId},
      include: {
        listing: {select: {name: true, fruitKey: true}},
        cart: {select: {name: true}},
        reservation: true,
      },
      orderBy: {createdAt: 'desc'},
      take: 25,
    });

    res.json({
      count: offers.length,
      offers: offers.map((o) => ({...o, qtyKg: Number(o.qtyKg)})),
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/offers/:id/accept — Atomic stock lock (`SELECT ... FOR UPDATE`), accepts offer,
 * deducts stock, and creates a 15-minute pickup OTP reservation.
 */
offersRouter.post('/:id/accept', requireAuth, requireRole('VENDOR'), async (req, res, next) => {
  try {
    const offerId = req.params.id;
    if (!z.string().uuid().safeParse(offerId).success) {
      res.status(400).json({error: 'Invalid offer ID.'});
      return;
    }

    const result = await prisma.$transaction(async (tx) => {
      const offer = await tx.bargainOffer.findUnique({
        where: {id: offerId},
        include: {cart: {select: {vendorId: true}}},
      });

      if (!offer) {
        return {status: 404 as const, error: 'Offer not found.'};
      }
      if (offer.cart.vendorId !== req.auth!.userId) {
        return {status: 403 as const, error: 'You do not own this pushcart offer.'};
      }
      if (offer.status !== 'PENDING') {
        return {status: 409 as const, error: `Offer is already ${offer.status.toLowerCase()}.`};
      }
      if (offer.expiresAt.getTime() <= Date.now()) {
        await tx.bargainOffer.update({
          where: {id: offerId},
          data: {status: 'EXPIRED', respondedAt: new Date()},
        });
        return {status: 409 as const, error: 'Offer has expired (5-minute window elapsed).'};
      }

      // Row-level lock to prevent double-booking
      const lockedRows = await tx.$queryRaw<Array<{id: string; stock_kg: number}>>`
        SELECT id, stock_kg::double precision AS stock_kg
        FROM listings
        WHERE id = ${offer.listingId}::uuid
        FOR UPDATE;
      `;

      const lockedListing = lockedRows[0];
      const requestedQty = Number(offer.qtyKg);
      if (!lockedListing || lockedListing.stock_kg < requestedQty) {
        return {
          status: 409 as const,
          error: `Insufficient stock remaining (${lockedListing?.stock_kg ?? 0} kg available).`,
        };
      }

      await tx.$executeRaw`
        UPDATE listings
        SET
          stock_kg = stock_kg - ${requestedQty},
          is_available = (stock_kg - ${requestedQty}) > 0,
          updated_at = NOW()
        WHERE id = ${offer.listingId}::uuid;
      `;

      const updatedOffer = await tx.bargainOffer.update({
        where: {id: offerId},
        data: {status: 'ACCEPTED', respondedAt: new Date()},
      });

      const pickupOtp = generatePickupOtp();
      const totalAmount = Math.max(1, Math.round(requestedQty * offer.offeredPricePerKg));
      const expiresAt = new Date(Date.now() + RESERVATION_EXPIRY_MINUTES * 60 * 1000);

      const reservation = await tx.reservation.create({
        data: {
          cartId: offer.cartId,
          listingId: offer.listingId,
          buyerId: offer.buyerId,
          bargainOfferId: offer.id,
          qtyKg: requestedQty,
          agreedPricePerKg: offer.offeredPricePerKg,
          totalAmount,
          pickupOtp,
          status: 'ACTIVE',
          expiresAt,
        },
      });

      return {status: 200 as const, offer: updatedOffer, reservation};
    });

    if (result.status !== 200) {
      res.status(result.status).json({error: result.error});
      return;
    }

    res.json({
      ok: true,
      offer: {...result.offer, qtyKg: Number(result.offer.qtyKg)},
      reservation: {...result.reservation, qtyKg: Number(result.reservation.qtyKg)},
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/offers/:id/reject — Vendor rejects a pending offer.
 */
offersRouter.post('/:id/reject', requireAuth, requireRole('VENDOR'), async (req, res, next) => {
  try {
    const offerId = req.params.id;
    if (!z.string().uuid().safeParse(offerId).success) {
      res.status(400).json({error: 'Invalid offer ID.'});
      return;
    }

    const offer = await prisma.bargainOffer.findUnique({
      where: {id: offerId},
      include: {cart: {select: {vendorId: true}}},
    });
    if (!offer) {
      res.status(404).json({error: 'Offer not found.'});
      return;
    }
    if (offer.cart.vendorId !== req.auth!.userId) {
      res.status(403).json({error: 'You do not own this pushcart offer.'});
      return;
    }
    if (offer.status !== 'PENDING') {
      res.status(409).json({error: `Offer is already ${offer.status.toLowerCase()}.`});
      return;
    }

    const updated = await prisma.bargainOffer.update({
      where: {id: offerId},
      data: {status: 'REJECTED', respondedAt: new Date()},
    });

    res.json({ok: true, offer: {...updated, qtyKg: Number(updated.qtyKg)}});
  } catch (err) {
    next(err);
  }
});
