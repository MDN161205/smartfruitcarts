-- =============================================================================
-- SmartCart — Production PostgreSQL + PostGIS Schema (schema.sql)
-- Safe to run directly in Supabase SQL Editor OR via psql.
-- Includes:
--   - PostGIS extension + pgcrypto
--   - 5 core tables: users, carts, listings, bargain_offers, reservations
--   - Strict CHECK constraints (floor price protection, non-negative stock, E.164 phone, 4-digit OTP)
--   - GIST spatial index on carts.location + indexes on cart_id and is_flash_deal
--   - Supabase Realtime publication for bargain_offers and listings
-- =============================================================================

-- On Supabase, if `CREATE EXTENSION postgis` reports "must be owner of table spatial_ref_sys",
-- enable PostGIS first via Dashboard -> Database -> Extensions -> postgis, then re-run this file.
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS postgis;

-- Enums (idempotent)
DO $$ BEGIN CREATE TYPE "UserRole" AS ENUM ('BUYER', 'VENDOR'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "LanguageCode" AS ENUM ('en', 'te', 'hi'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "FruitKey" AS ENUM ('banana', 'mango', 'apple', 'orange', 'pomegranate', 'grapes'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "BargainStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED', 'EXPIRED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "ReservationStatus" AS ENUM ('ACTIVE', 'CANCELLED', 'EXPIRED', 'COMPLETED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Shared updated_at trigger
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 1. users
CREATE TABLE IF NOT EXISTS "users" (
  "id"            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "phone"         VARCHAR(20) NOT NULL UNIQUE,
  "role"          "UserRole" NOT NULL DEFAULT 'BUYER',
  "display_name"  VARCHAR(120),
  "language"      "LanguageCode" NOT NULL DEFAULT 'en',
  "is_verified"   BOOLEAN NOT NULL DEFAULT FALSE,
  "last_login_at" TIMESTAMPTZ(6),
  "created_at"    TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  "updated_at"    TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  CONSTRAINT "chk_users_phone_e164" CHECK ("phone" ~ '^\+[1-9][0-9]{7,14}$')
);
CREATE INDEX IF NOT EXISTS "idx_users_role" ON "users" ("role");

-- 2. carts (PostGIS geography(Point, 4326) — always ST_MakePoint(longitude, latitude))
CREATE TABLE IF NOT EXISTS "carts" (
  "id"               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "vendor_id"        UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "name"             VARCHAR(140) NOT NULL,
  "location_label"   VARCHAR(160) NOT NULL,
  "latitude"         DOUBLE PRECISION NOT NULL,
  "longitude"        DOUBLE PRECISION NOT NULL,
  "location"         geography(Point, 4326) NOT NULL,
  "is_open"          BOOLEAN NOT NULL DEFAULT TRUE,
  "is_flash_deal"    BOOLEAN NOT NULL DEFAULT FALSE,
  "flash_expires_at" TIMESTAMPTZ(6),
  "created_at"       TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  "updated_at"       TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  CONSTRAINT "chk_carts_latitude" CHECK ("latitude" BETWEEN -90 AND 90),
  CONSTRAINT "chk_carts_longitude" CHECK ("longitude" BETWEEN -180 AND 180)
);
CREATE INDEX IF NOT EXISTS "idx_carts_vendor_id" ON "carts" ("vendor_id");
CREATE INDEX IF NOT EXISTS "idx_carts_is_flash_deal" ON "carts" ("is_flash_deal");
CREATE INDEX IF NOT EXISTS "idx_carts_status" ON "carts" ("is_open", "is_flash_deal");
CREATE INDEX IF NOT EXISTS "idx_carts_location_gist" ON "carts" USING GIST ("location");

-- Automatically sync geography(Point, 4326) with ST_MakePoint(longitude, latitude)
CREATE OR REPLACE FUNCTION sync_cart_location()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.location IS NULL
     OR (TG_OP = 'UPDATE' AND (NEW.latitude <> OLD.latitude OR NEW.longitude <> OLD.longitude)) THEN
    NEW.location = ST_SetSRID(ST_MakePoint(NEW.longitude, NEW.latitude), 4326)::geography;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_carts_sync_location ON "carts";
CREATE TRIGGER trg_carts_sync_location
  BEFORE INSERT OR UPDATE ON "carts"
  FOR EACH ROW EXECUTE FUNCTION sync_cart_location();

-- 3. listings (CRITICAL floor price + non-negative stock CHECK constraints)
CREATE TABLE IF NOT EXISTS "listings" (
  "id"                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "cart_id"               UUID NOT NULL REFERENCES "carts"("id") ON DELETE CASCADE,
  "fruit_key"             "FruitKey" NOT NULL,
  "name"                  VARCHAR(120) NOT NULL,
  "price_per_kg"          INTEGER NOT NULL,
  "original_price_per_kg" INTEGER,
  "floor_price_per_kg"    INTEGER NOT NULL,
  "max_price_per_kg"      INTEGER NOT NULL,
  "stock_kg"              NUMERIC(8, 2) NOT NULL,
  "image_url"             VARCHAR(500),
  "is_available"          BOOLEAN NOT NULL DEFAULT TRUE,
  "created_at"            TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  "updated_at"            TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  CONSTRAINT "uq_listings_cart_fruit" UNIQUE ("cart_id", "fruit_key"),
  CONSTRAINT "chk_listings_price_bounds" CHECK (
    "floor_price_per_kg" > 0
    AND "max_price_per_kg" >= "floor_price_per_kg"
    AND "price_per_kg" >= "floor_price_per_kg"
    AND "price_per_kg" <= "max_price_per_kg"
  ),
  CONSTRAINT "chk_listings_stock_non_negative" CHECK ("stock_kg" >= 0)
);
CREATE INDEX IF NOT EXISTS "idx_listings_cart_id" ON "listings" ("cart_id");
CREATE INDEX IF NOT EXISTS "idx_listings_cart_available" ON "listings" ("cart_id", "is_available");
CREATE INDEX IF NOT EXISTS "idx_listings_fruit_key" ON "listings" ("fruit_key");

-- 4. bargain_offers (5-minute expiry window)
CREATE TABLE IF NOT EXISTS "bargain_offers" (
  "id"                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "cart_id"              UUID NOT NULL REFERENCES "carts"("id") ON DELETE CASCADE,
  "listing_id"           UUID NOT NULL REFERENCES "listings"("id") ON DELETE CASCADE,
  "buyer_id"             UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "qty_kg"               NUMERIC(8, 2) NOT NULL,
  "listed_price_per_kg"  INTEGER NOT NULL,
  "offered_price_per_kg" INTEGER NOT NULL,
  "status"               "BargainStatus" NOT NULL DEFAULT 'PENDING',
  "expires_at"           TIMESTAMPTZ(6) NOT NULL,
  "responded_at"         TIMESTAMPTZ(6),
  "created_at"           TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  "updated_at"           TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  CONSTRAINT "chk_bargain_offers_qty_positive" CHECK ("qty_kg" > 0),
  CONSTRAINT "chk_bargain_offers_prices_positive" CHECK (
    "listed_price_per_kg" > 0 AND "offered_price_per_kg" > 0
  )
);
CREATE INDEX IF NOT EXISTS "idx_bargain_offers_cart_id" ON "bargain_offers" ("cart_id");
CREATE INDEX IF NOT EXISTS "idx_bargain_offers_cart_status" ON "bargain_offers" ("cart_id", "status", "expires_at");
CREATE INDEX IF NOT EXISTS "idx_bargain_offers_buyer_created" ON "bargain_offers" ("buyer_id", "created_at");

-- 5. reservations (15-minute OTP lock)
CREATE TABLE IF NOT EXISTS "reservations" (
  "id"                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "cart_id"             UUID NOT NULL REFERENCES "carts"("id") ON DELETE CASCADE,
  "listing_id"          UUID NOT NULL REFERENCES "listings"("id") ON DELETE CASCADE,
  "buyer_id"            UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "bargain_offer_id"    UUID UNIQUE REFERENCES "bargain_offers"("id") ON DELETE SET NULL,
  "qty_kg"              NUMERIC(8, 2) NOT NULL,
  "agreed_price_per_kg" INTEGER NOT NULL,
  "total_amount"        INTEGER NOT NULL,
  "pickup_otp"          CHAR(4) NOT NULL,
  "status"              "ReservationStatus" NOT NULL DEFAULT 'ACTIVE',
  "expires_at"          TIMESTAMPTZ(6) NOT NULL,
  "completed_at"        TIMESTAMPTZ(6),
  "cancelled_at"        TIMESTAMPTZ(6),
  "created_at"          TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  "updated_at"          TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  CONSTRAINT "chk_reservations_qty_positive" CHECK ("qty_kg" > 0),
  CONSTRAINT "chk_reservations_amount_positive" CHECK ("agreed_price_per_kg" > 0 AND "total_amount" > 0),
  CONSTRAINT "chk_reservations_otp_digits" CHECK ("pickup_otp" ~ '^[0-9]{4}$')
);
CREATE INDEX IF NOT EXISTS "idx_reservations_cart_id" ON "reservations" ("cart_id");
CREATE INDEX IF NOT EXISTS "idx_reservations_cart_status" ON "reservations" ("cart_id", "status", "expires_at");
CREATE INDEX IF NOT EXISTS "idx_reservations_buyer_status" ON "reservations" ("buyer_id", "status");
CREATE INDEX IF NOT EXISTS "idx_reservations_otp_status" ON "reservations" ("pickup_otp", "status");

-- Attach updated_at triggers
DROP TRIGGER IF EXISTS trg_users_updated_at ON "users";
CREATE TRIGGER trg_users_updated_at BEFORE UPDATE ON "users" FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_carts_updated_at ON "carts";
CREATE TRIGGER trg_carts_updated_at BEFORE UPDATE ON "carts" FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_listings_updated_at ON "listings";
CREATE TRIGGER trg_listings_updated_at BEFORE UPDATE ON "listings" FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_bargain_offers_updated_at ON "bargain_offers";
CREATE TRIGGER trg_bargain_offers_updated_at BEFORE UPDATE ON "bargain_offers" FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_reservations_updated_at ON "reservations";
CREATE TRIGGER trg_reservations_updated_at BEFORE UPDATE ON "reservations" FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Enable Supabase Realtime on bargain_offers and listings (no-op on vanilla Postgres without publication)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE "bargain_offers";
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE "listings";
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
  END IF;
END $$;
