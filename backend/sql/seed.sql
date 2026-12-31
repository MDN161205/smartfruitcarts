-- =============================================================================
-- SmartCart — Idempotent Seed Data (seed.sql)
-- Seeds 1 demo buyer + 12 pushcart vendors & carts around (17.3850, 78.4867)
-- (10 carts within 2000m radius, 2 just outside to validate ST_DWithin filtering).
-- PostGIS rule: ST_MakePoint(longitude, latitude) — LONGITUDE FIRST!
-- Safe to run repeatedly in Supabase SQL Editor or psql.
-- =============================================================================

-- Demo buyer
INSERT INTO "users" ("phone", "role", "display_name", "language", "is_verified")
VALUES ('+919876543210', 'BUYER', 'Demo Buyer', 'en', TRUE)
ON CONFLICT ("phone") DO UPDATE
  SET "role" = EXCLUDED."role", "display_name" = EXCLUDED."display_name", "is_verified" = TRUE;

-- 12 Vendors, Carts, and Listings
DO $$
DECLARE
  v_flash_expiry TIMESTAMPTZ := NOW() + INTERVAL '90 minutes';
  v_vendor_id UUID;
  v_cart_id UUID;
  rec RECORD;
  item RECORD;
BEGIN
  FOR rec IN
    SELECT * FROM (VALUES
      ('+919876543211', 'Raju',      'te', 'Raju Fresh Fruits - Bus Stand',       'Bus Stand Road',           17.3871, 78.4869, TRUE,  TRUE),
      ('+919876543212', 'Lakshmi',   'te', 'Lakshmi Fruit Cart - Market Cross',   'Market Cross',             17.3822, 78.4910, TRUE,  TRUE),
      ('+919876543213', 'Suresh',    'te', 'Suresh Citrus Cart - Gandhi Park',    'Gandhi Park Gate',         17.3841, 78.4832, TRUE,  FALSE),
      ('+919876543214', 'Padma',     'te', 'Padma Pushcart - Campus North Gate',  'University North Gate',    17.3910, 78.4898, TRUE,  TRUE),
      ('+919876543215', 'Venkatesh', 'te', 'Venkatesh Mango Stall - Library Road','Central Library Corner',   17.3886, 78.4804, TRUE,  FALSE),
      ('+919876543216', 'Shankar',   'hi', 'Shankar Seasonal Cart - Hostel Circle','Boys Hostel Circle',      17.3802, 78.4820, TRUE,  TRUE),
      ('+919876543217', 'Anitha',    'te', 'Anitha Green Cart - Metro Exit B',    'Metro Station Exit B',     17.3935, 78.4841, TRUE,  FALSE),
      ('+919876543218', 'Imran',     'hi', 'Imran Fresh Fruits - Clock Tower',    'Old Clock Tower',          17.3792, 78.4945, TRUE,  TRUE),
      ('+919876543219', 'Kavitha',   'te', 'Kavitha Morning Cart - Hospital Lane','Town Hospital Lane',       17.3860, 78.4978, TRUE,  FALSE),
      ('+919876543220', 'Mahesh',    'en', 'Mahesh Campus Cart - Sports Complex', 'Sports Complex Gate',      17.3968, 78.4932, TRUE,  TRUE),
      ('+919876543221', 'Ramesh',    'te', 'Ramesh Highway Cart - Ring Road',     'Outer Ring Road Junction', 17.4058, 78.4865, TRUE,  FALSE),
      ('+919876543222', 'Farhan',    'hi', 'Farhan Wholesale Cart - Depot East',  'East Bus Depot',           17.3720, 78.5065, TRUE,  TRUE)
    ) AS t(phone, display_name, lang, cart_name, loc_label, lat, lng, is_open, is_flash)
  LOOP
    INSERT INTO "users" ("phone", "role", "display_name", "language", "is_verified")
    VALUES (rec.phone, 'VENDOR', rec.display_name, rec.lang::"LanguageCode", TRUE)
    ON CONFLICT ("phone") DO UPDATE
      SET "role" = 'VENDOR', "display_name" = EXCLUDED."display_name", "is_verified" = TRUE
    RETURNING "id" INTO v_vendor_id;

    SELECT "id" INTO v_cart_id FROM "carts" WHERE "vendor_id" = v_vendor_id LIMIT 1;

    IF v_cart_id IS NULL THEN
      INSERT INTO "carts" (
        "vendor_id", "name", "location_label", "latitude", "longitude", "location",
        "is_open", "is_flash_deal", "flash_expires_at"
      )
      VALUES (
        v_vendor_id, rec.cart_name, rec.loc_label, rec.lat, rec.lng,
        ST_SetSRID(ST_MakePoint(rec.lng, rec.lat), 4326)::geography,
        rec.is_open, rec.is_flash, CASE WHEN rec.is_flash THEN v_flash_expiry ELSE NULL END
      )
      RETURNING "id" INTO v_cart_id;
    ELSE
      UPDATE "carts"
      SET "name" = rec.cart_name,
          "location_label" = rec.loc_label,
          "latitude" = rec.lat,
          "longitude" = rec.lng,
          "location" = ST_SetSRID(ST_MakePoint(rec.lng, rec.lat), 4326)::geography,
          "is_open" = rec.is_open,
          "is_flash_deal" = rec.is_flash,
          "flash_expires_at" = CASE WHEN rec.is_flash THEN v_flash_expiry ELSE NULL END
      WHERE "id" = v_cart_id;
    END IF;

    -- Seed fruit listings per cart
    FOR item IN
      SELECT * FROM (VALUES
        ('+919876543211', 'banana',      'Yelakki Banana',      40,  50,   30,  55,  8.00),
        ('+919876543211', 'mango',       'Banganapalli Mango',  60,  75,   45,  85,  5.00),
        ('+919876543211', 'apple',       'Shimla Apple',       120,  NULL, 95, 145,  4.00),
        ('+919876543212', 'mango',       'Banganapalli Mango',  55,  75,   45,  80,  6.00),
        ('+919876543212', 'grapes',      'Thompson Grapes',     70,  85,   55,  90,  4.00),
        ('+919876543213', 'orange',      'Nagpur Orange',       50,  NULL, 38,  65,  9.00),
        ('+919876543213', 'pomegranate', 'Ruby Pomegranate',   105,  NULL, 85, 130,  4.00),
        ('+919876543214', 'banana',      'Yelakki Banana',      36,  48,   28,  52, 12.00),
        ('+919876543214', 'apple',       'Shimla Apple',       115, 135,   95, 145,  5.00),
        ('+919876543215', 'mango',       'Banganapalli Mango',  62,  NULL, 48,  85, 10.00),
        ('+919876543215', 'pomegranate', 'Ruby Pomegranate',   112, 128,   88, 140,  3.00),
        ('+919876543216', 'grapes',      'Thompson Grapes',     65,  80,   50,  90,  7.00),
        ('+919876543216', 'orange',      'Nagpur Orange',       46,  60,   36,  65,  8.00),
        ('+919876543217', 'apple',       'Shimla Apple',       118,  NULL, 95, 140,  6.00),
        ('+919876543217', 'banana',      'Yelakki Banana',      42,  NULL, 30,  55,  9.00),
        ('+919876543218', 'pomegranate', 'Ruby Pomegranate',    98, 120,   85, 135,  5.00),
        ('+919876543218', 'mango',       'Banganapalli Mango',  58,  72,   45,  82,  6.00),
        ('+919876543219', 'orange',      'Nagpur Orange',       52,  NULL, 40,  68,  7.00),
        ('+919876543219', 'banana',      'Yelakki Banana',      40,  NULL, 30,  55,  6.00),
        ('+919876543220', 'grapes',      'Thompson Grapes',     68,  85,   55,  92,  5.00),
        ('+919876543220', 'apple',       'Shimla Apple',       112, 130,   95, 140,  4.00),
        ('+919876543221', 'banana',      'Yelakki Banana',      38,  NULL, 28,  52, 14.00),
        ('+919876543222', 'mango',       'Banganapalli Mango',  54,  70,   42,  80, 18.00)
      ) AS li(phone, fruit_key, fruit_name, price, orig_price, floor_price, max_price, stock)
      WHERE li.phone = rec.phone
    LOOP
      INSERT INTO "listings" (
        "cart_id", "fruit_key", "name", "price_per_kg", "original_price_per_kg",
        "floor_price_per_kg", "max_price_per_kg", "stock_kg", "is_available"
      )
      VALUES (
        v_cart_id, item.fruit_key::"FruitKey", item.fruit_name, item.price, item.orig_price,
        item.floor_price, item.max_price, item.stock, item.stock > 0
      )
      ON CONFLICT ("cart_id", "fruit_key") DO UPDATE
        SET "name" = EXCLUDED."name",
            "price_per_kg" = EXCLUDED."price_per_kg",
            "original_price_per_kg" = EXCLUDED."original_price_per_kg",
            "floor_price_per_kg" = EXCLUDED."floor_price_per_kg",
            "max_price_per_kg" = EXCLUDED."max_price_per_kg",
            "stock_kg" = EXCLUDED."stock_kg",
            "is_available" = EXCLUDED."is_available";
    END LOOP;
  END LOOP;
END $$;
