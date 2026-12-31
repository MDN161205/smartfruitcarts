import crypto from 'node:crypto';
import {Router} from 'express';
import {z} from 'zod';
import {prisma} from '../db/prisma.js';
import {requireAuth, requireRole} from '../middleware/auth.js';

export const RESERVATION_TTL_MINUTES = 15;

export const CreateReservationSchema = z.object({
  listingId: z.string().uuid(),
  qtyKg: z.coerce.number().positive().max(100),
});

export const VerifyOtpSchema = z.object({
  pickupOtp: z.string().regex(/^\d{4}$/, 'pickupOtp must be 4 digits'),
});

function generatePickupOtp(): string {
  return String(crypto.randomInt(1000, 10000));
}

export const reservationsRouter = Router();

/**
 * POST /api/reservations — Atomic stock lock using `SELECT ... FOR UPDATE`.
 * If stock_kg < requested qtyKg, transaction rolls back and returns HTTP 409 Conflict.
 */
reservationsRouter.post('/', requireAuth, requireRole('BUYER'), async (req, res, next) => {
  try {
    const body = CreateReservationSchema.parse(req.body);

    const outcome = await prisma.$transaction(async (tx) => {
      const lockedRows = await tx.$queryRaw<
        Array<{
          id: string;
          cart_id: string;
          price_per_kg: number;
          stock_kg: number;
          is_available: boolean;
        }>
      >`
        SELECT
          id,
          cart_id,
          price_per_kg,
          stock_kg::double precision AS stock_kg,
          is_available
        FROM listings
        WHERE id = ${body.listingId}::uuid
        FOR UPDATE;
      `;

      const listing = lockedRows[0];
      if (!listing || !listing.is_available) {
        return {status: 404 as const, error: 'Listing not found or unavailable.'};
      }

      if (listing.stock_kg < body.qtyKg) {
        return {
          status: 409 as const,
          error: `Only ${listing.stock_kg} kg left in stock — cannot reserve ${body.qtyKg} kg.`,
        };
      }

      await tx.$executeRaw`
        UPDATE listings
        SET
          stock_kg = stock_kg - ${body.qtyKg},
          is_available = (stock_kg - ${body.qtyKg}) > 0,
          updated_at = NOW()
        WHERE id = ${listing.id}::uuid;
      `;

      const pickupOtp = generatePickupOtp();
      const totalAmount = Math.max(1, Math.round(body.qtyKg * listing.price_per_kg));
      const expiresAt = new Date(Date.now() + RESERVATION_TTL_MINUTES * 60 * 1000);

      const reservation = await tx.reservation.create({
        data: {
          cartId: listing.cart_id,
          listingId: listing.id,
          buyerId: req.auth!.userId,
          qtyKg: body.qtyKg,
          agreedPricePerKg: listing.price_per_kg,
          totalAmount,
          pickupOtp,
          status: 'ACTIVE',
          expiresAt,
        },
        include: {
          cart: {select: {name: true, locationLabel: true, latitude: true, longitude: true}},
          listing: {select: {name: true, fruitKey: true}},
        },
      });

      return {status: 201 as const, reservation};
    });

    if (outcome.status !== 201) {
      res.status(outcome.status).json({error: outcome.error});
      return;
    }

    res.status(201).json({
      reservation: {...outcome.reservation, qtyKg: Number(outcome.reservation.qtyKg)},
    });
  } catch (err) {
    next(err);
  }
});

reservationsRouter.get('/mine', requireAuth, requireRole('BUYER'), async (req, res, next) => {
  try {
    const reservations = await prisma.reservation.findMany({
      where: {buyerId: req.auth!.userId},
      include: {
        cart: {select: {name: true, locationLabel: true, latitude: true, longitude: true}},
        listing: {select: {name: true, fruitKey: true}},
      },
      orderBy: {createdAt: 'desc'},
      take: 20,
    });

    res.json({
      count: reservations.length,
      reservations: reservations.map((r) => ({...r, qtyKg: Number(r.qtyKg)})),
    });
  } catch (err) {
    next(err);
  }
});

reservationsRouter.get('/cart', requireAuth, requireRole('VENDOR'), async (req, res, next) => {
  try {
    const reservations = await prisma.reservation.findMany({
      where: {
        cart: {vendorId: req.auth!.userId},
        status: 'ACTIVE',
        expiresAt: {gt: new Date()},
      },
      include: {
        listing: {select: {name: true, fruitKey: true}},
      },
      orderBy: {createdAt: 'desc'},
    });

    res.json({
      count: reservations.length,
      reservations: reservations.map((r) => ({...r, qtyKg: Number(r.qtyKg)})),
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/reservations/:id/verify — Vendor verifies the buyer's 4-digit Pickup OTP.
 */
reservationsRouter.post('/:id/verify', requireAuth, requireRole('VENDOR'), async (req, res, next) => {
  try {
    const id = req.params.id;
    if (!z.string().uuid().safeParse(id).success) {
      res.status(400).json({error: 'Invalid reservation ID.'});
      return;
    }

    const body = VerifyOtpSchema.parse(req.body);
    const reservation = await prisma.reservation.findUnique({
      where: {id},
      include: {cart: {select: {vendorId: true}}},
    });

    if (!reservation) {
      res.status(404).json({error: 'Reservation not found.'});
      return;
    }
    if (reservation.cart.vendorId !== req.auth!.userId) {
      res.status(403).json({error: 'You do not own this pushcart reservation.'});
      return;
    }
    if (reservation.status !== 'ACTIVE') {
      res.status(409).json({error: `Reservation is already ${reservation.status.toLowerCase()}.`});
      return;
    }
    if (reservation.expiresAt.getTime() <= Date.now()) {
      await prisma.reservation.update({
        where: {id},
        data: {status: 'EXPIRED'},
      });
      res.status(409).json({error: 'Reservation OTP has expired.'});
      return;
    }
    if (reservation.pickupOtp !== body.pickupOtp) {
      res.status(400).json({error: 'Incorrect 4-digit Pickup OTP.'});
      return;
    }

    const updated = await prisma.reservation.update({
      where: {id},
      data: {status: 'COMPLETED', completedAt: new Date()},
    });

    res.json({
      ok: true,
      reservation: {...updated, qtyKg: Number(updated.qtyKg)},
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/reservations/:id/cancel — Buyer cancels active hold; atomically restores stock.
 */
reservationsRouter.post('/:id/cancel', requireAuth, requireRole('BUYER'), async (req, res, next) => {
  try {
    const id = req.params.id;
    if (!z.string().uuid().safeParse(id).success) {
      res.status(400).json({error: 'Invalid reservation ID.'});
      return;
    }

    const outcome = await prisma.$transaction(async (tx) => {
      const reservation = await tx.reservation.findUnique({where: {id}});
      if (!reservation) {
        return {status: 404 as const, error: 'Reservation not found.'};
      }
      if (reservation.buyerId !== req.auth!.userId) {
        return {status: 403 as const, error: 'You cannot cancel another buyer reservation.'};
      }
      if (reservation.status !== 'ACTIVE') {
        return {status: 409 as const, error: `Reservation is already ${reservation.status.toLowerCase()}.`};
      }

      await tx.$executeRaw`
        UPDATE listings
        SET
          stock_kg = stock_kg + ${Number(reservation.qtyKg)},
          is_available = TRUE,
          updated_at = NOW()
        WHERE id = ${reservation.listingId}::uuid;
      `;

      const updated = await tx.reservation.update({
        where: {id},
        data: {status: 'CANCELLED', cancelledAt: new Date()},
      });
      return {status: 200 as const, reservation: updated};
    });

    if (outcome.status !== 200) {
      res.status(outcome.status).json({error: outcome.error});
      return;
    }

    res.json({
      ok: true,
      reservation: {...outcome.reservation, qtyKg: Number(outcome.reservation.qtyKg)},
    });
  } catch (err) {
    next(err);
  }
});
