import {prisma} from '../db/prisma.js';

export const DEFAULT_FLASH_DROP_PERCENT = 15;
export const DEFAULT_FLASH_DURATION_MINUTES = 90;

/**
 * Pure helper computing the new flash-clearance price strictly clamped >= floorPricePerKg.
 */
export function computeFlashPrice(
  currentPricePerKg: number,
  floorPricePerKg: number,
  dropPercent: number = DEFAULT_FLASH_DROP_PERCENT,
): number {
  const factor = Math.max(0, Math.min(0.5, dropPercent / 100));
  const discounted = Math.round(currentPricePerKg * (1 - factor));
  return Math.max(floorPricePerKg, discounted);
}

export interface FlashDropSummary {
  cartsUpdated: number;
  listingsDropped: number;
  dropPercent: number;
  flashExpiresAt: string;
}

/**
 * Runs the 7:30 PM Evening Flash Clearance price drop.
 * Called identically by the `node-cron` scheduler AND the Viva Demo Switch endpoint
 * (`POST /api/carts/flash-drop`). Guarantees `price_per_kg >= floor_price_per_kg` in SQL.
 */
export async function runEveningFlashDrop(options?: {
  vendorId?: string;
  dropPercent?: number;
  durationMinutes?: number;
}): Promise<FlashDropSummary> {
  const dropPercent = Math.max(5, Math.min(40, options?.dropPercent ?? DEFAULT_FLASH_DROP_PERCENT));
  const durationMinutes = Math.max(
    15,
    Math.min(240, options?.durationMinutes ?? DEFAULT_FLASH_DURATION_MINUTES),
  );
  const multiplier = 1 - dropPercent / 100;
  const flashExpiresAt = new Date(Date.now() + durationMinutes * 60 * 1000);
  const vendorId = options?.vendorId ?? null;

  const result = await prisma.$transaction(async (tx) => {
    const cartsUpdated = await tx.$executeRaw`
      UPDATE carts
      SET
        is_flash_deal = TRUE,
        flash_expires_at = ${flashExpiresAt},
        updated_at = NOW()
      WHERE is_open = TRUE
        AND (${vendorId}::uuid IS NULL OR vendor_id = ${vendorId}::uuid);
    `;

    const listingsDropped = await tx.$executeRaw`
      UPDATE listings l
      SET
        original_price_per_kg = COALESCE(l.original_price_per_kg, l.price_per_kg),
        price_per_kg = GREATEST(
          l.floor_price_per_kg,
          ROUND(l.price_per_kg * ${multiplier})::integer
        ),
        updated_at = NOW()
      FROM carts c
      WHERE l.cart_id = c.id
        AND c.is_open = TRUE
        AND l.is_available = TRUE
        AND l.stock_kg > 0
        AND (${vendorId}::uuid IS NULL OR c.vendor_id = ${vendorId}::uuid)
        AND l.price_per_kg > l.floor_price_per_kg;
    `;

    return {
      cartsUpdated: Number(cartsUpdated),
      listingsDropped: Number(listingsDropped),
    };
  });

  return {
    cartsUpdated: result.cartsUpdated,
    listingsDropped: result.listingsDropped,
    dropPercent,
    flashExpiresAt: flashExpiresAt.toISOString(),
  };
}
