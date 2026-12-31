-- SmartCart PostGIS Geo-Schema Verification & 2000m Radius Tuning Script
-- Run against a migrated + seeded Postgres+PostGIS database:
--   psql "$DATABASE_URL" -f scripts/verify-geo-schema.sql

\echo '=== 1. Verify PostGIS extension ==='
SELECT extname, extversion
FROM pg_extension
WHERE extname = 'postgis';

\echo '=== 2. Verify 5 core tables exist ==='
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public'
  AND table_name IN ('users', 'carts', 'listings', 'bargain_offers', 'reservations')
ORDER BY table_name;

\echo '=== 3. Verify GIST index on carts.location ==='
SELECT indexname, indexdef
FROM pg_indexes
WHERE schemaname = 'public'
  AND tablename = 'carts'
  AND indexdef ILIKE '%USING gist%';

\echo '=== 4. Refresh planner stats before EXPLAIN ==='
ANALYZE carts;
ANALYZE listings;

\echo '=== 5. Tuned 2000m ST_DWithin + json_agg listings query ==='
EXPLAIN ANALYZE
WITH origin AS (
  SELECT ST_SetSRID(ST_MakePoint(78.4867, 17.3850), 4326)::geography AS pt
)
SELECT
  c.id,
  c.name,
  c.location_label,
  c.is_flash_deal,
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
        'stockKg', l.stock_kg::double precision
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
  AND ST_DWithin(c.location, o.pt, 2000)
GROUP BY c.id, o.pt
ORDER BY distance_meters ASC
LIMIT 50;
