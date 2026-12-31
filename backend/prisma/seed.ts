import fs from 'node:fs';
import path from 'node:path';
import {FruitKey, LanguageCode, PrismaClient, UserRole} from '@prisma/client';

interface SeedListing {
  fruitKey: keyof typeof FruitKey;
  name: string;
  pricePerKg: number;
  originalPricePerKg: number | null;
  floorPricePerKg: number;
  maxPricePerKg: number;
  stockKg: number;
}

interface SeedCart {
  vendorPhone: string;
  vendorName: string;
  language: keyof typeof LanguageCode;
  name: string;
  locationLabel: string;
  latitude: number;
  longitude: number;
  isOpen: boolean;
  isFlashDeal: boolean;
  listings: SeedListing[];
}

const prisma = new PrismaClient();

async function seed() {
  const dataPath = path.resolve(import.meta.dirname, 'mock-carts.json');
  const mockCarts = JSON.parse(fs.readFileSync(dataPath, 'utf-8')) as SeedCart[];

  console.log(`Seeding ${mockCarts.length} SmartCart pushcarts into PostGIS...`);

  // Ensure demo buyer account exists
  await prisma.user.upsert({
    where: {phone: '+919876543210'},
    update: {role: UserRole.BUYER, displayName: 'Demo Buyer', isVerified: true},
    create: {
      phone: '+919876543210',
      role: UserRole.BUYER,
      displayName: 'Demo Buyer',
      language: LanguageCode.en,
      isVerified: true,
    },
  });

  const flashExpiry = new Date(Date.now() + 45 * 60 * 1000);

  for (const entry of mockCarts) {
    const vendor = await prisma.user.upsert({
      where: {phone: entry.vendorPhone},
      update: {
        role: UserRole.VENDOR,
        displayName: entry.vendorName,
        language: LanguageCode[entry.language],
        isVerified: true,
      },
      create: {
        phone: entry.vendorPhone,
        role: UserRole.VENDOR,
        displayName: entry.vendorName,
        language: LanguageCode[entry.language],
        isVerified: true,
      },
    });

    const existingCart = await prisma.cart.findFirst({
      where: {vendorId: vendor.id},
      select: {id: true},
    });

    let cartId: string;
    if (existingCart) {
      await prisma.$executeRaw`
        UPDATE carts
        SET
          name = ${entry.name},
          location_label = ${entry.locationLabel},
          latitude = ${entry.latitude},
          longitude = ${entry.longitude},
          location = ST_SetSRID(ST_MakePoint(${entry.longitude}, ${entry.latitude}), 4326)::geography,
          is_open = ${entry.isOpen},
          is_flash_deal = ${entry.isFlashDeal},
          flash_expires_at = ${entry.isFlashDeal ? flashExpiry : null}
        WHERE id = ${existingCart.id}::uuid;
      `;
      cartId = existingCart.id;
    } else {
      const inserted = await prisma.$queryRaw<Array<{id: string}>>`
        INSERT INTO carts (
          vendor_id, name, location_label, latitude, longitude, location, is_open, is_flash_deal, flash_expires_at
        )
        VALUES (
          ${vendor.id}::uuid,
          ${entry.name},
          ${entry.locationLabel},
          ${entry.latitude},
          ${entry.longitude},
          ST_SetSRID(ST_MakePoint(${entry.longitude}, ${entry.latitude}), 4326)::geography,
          ${entry.isOpen},
          ${entry.isFlashDeal},
          ${entry.isFlashDeal ? flashExpiry : null}
        )
        RETURNING id;
      `;
      cartId = inserted[0].id;
    }

    for (const item of entry.listings) {
      await prisma.listing.upsert({
        where: {
          uq_listings_cart_fruit: {
            cartId,
            fruitKey: FruitKey[item.fruitKey],
          },
        },
        update: {
          name: item.name,
          pricePerKg: item.pricePerKg,
          originalPricePerKg: item.originalPricePerKg,
          floorPricePerKg: item.floorPricePerKg,
          maxPricePerKg: item.maxPricePerKg,
          stockKg: item.stockKg,
          isAvailable: item.stockKg > 0,
        },
        create: {
          cartId,
          fruitKey: FruitKey[item.fruitKey],
          name: item.name,
          pricePerKg: item.pricePerKg,
          originalPricePerKg: item.originalPricePerKg,
          floorPricePerKg: item.floorPricePerKg,
          maxPricePerKg: item.maxPricePerKg,
          stockKg: item.stockKg,
          isAvailable: item.stockKg > 0,
        },
      });
    }
  }

  console.log(`Seed complete: ${mockCarts.length} carts ready around (17.3850, 78.4867).`);
}

seed()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
