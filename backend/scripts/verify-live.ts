// Reusable live verification script for SmartCart API + IPv6 Supabase PostGIS.
import path from 'node:path';
import dotenv from 'dotenv';

dotenv.config({path: path.resolve(import.meta.dirname, '..', '.env')});

import {createApp} from '../src/app.js';
import {prisma} from '../src/db/prisma.js';

async function main() {
  const server = createApp().listen(0);
  const address = server.address();
  if (!address || typeof address === 'string') {
    throw new Error('Failed to bind ephemeral port.');
  }
  const base = `http://127.0.0.1:${address.port}`;

  try {
    // 1. Health & PostGIS version
    const health = await fetch(`${base}/api/health`).then((r) => r.json());
    console.log('1) /api/health:', JSON.stringify(health));

    // 2. Schema tables, GIST index, Realtime publication, counts
    const tables = await prisma.$queryRaw<Array<{table_name: string}>>`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public'
        AND table_name IN ('users', 'carts', 'listings', 'bargain_offers', 'reservations')
      ORDER BY table_name;
    `;
    const gist = await prisma.$queryRaw<Array<{indexname: string; indexdef: string}>>`
      SELECT indexname, indexdef
      FROM pg_indexes
      WHERE schemaname = 'public'
        AND tablename = 'carts'
        AND indexdef ILIKE '%USING gist%';
    `;
    const realtime = await prisma.$queryRaw<Array<{tablename: string}>>`
      SELECT tablename
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND tablename IN ('bargain_offers', 'listings')
      ORDER BY tablename;
    `;
    const counts = await prisma.$queryRaw<Array<{users: number; carts: number; listings: number}>>`
      SELECT
        (SELECT COUNT(*)::int FROM users) AS users,
        (SELECT COUNT(*)::int FROM carts) AS carts,
        (SELECT COUNT(*)::int FROM listings) AS listings;
    `;
    console.log('2) Core tables:', tables.map((t) => t.table_name));
    console.log('3) GIST index:', gist.map((g) => g.indexname));
    console.log('4) Supabase Realtime tables:', realtime.map((r) => r.tablename));
    console.log('5) Row counts:', counts[0]);

    // 3. Nearby 2000m ST_DWithin + json_agg query
    const nearby = (await fetch(
      `${base}/api/carts/nearby?lat=17.3850&lng=78.4867&radiusMeters=2000`,
    ).then((r) => r.json())) as {
      count: number;
      carts: Array<{name: string; distanceMeters: number; minPricePerKg: number; listings: unknown[]}>;
    };
    console.log('6) /api/carts/nearby (2000m) count:', nearby.count);
    if (nearby.carts?.length > 0) {
      console.log('   Closest cart:', {
        name: nearby.carts[0].name,
        distanceMeters: nearby.carts[0].distanceMeters,
        minPricePerKg: nearby.carts[0].minPricePerKg,
        aggregatedListings: nearby.carts[0].listings.length,
      });
    }

    // 4. Nearby 2000m flash deals only
    const flash = (await fetch(
      `${base}/api/carts/nearby?lat=17.3850&lng=78.4867&radiusMeters=2000&flashOnly=true`,
    ).then((r) => r.json())) as {count: number};
    console.log('7) /api/carts/nearby (2000m, flashOnly=true) count:', flash.count);

    // 5. Nearby 5000m (should return all 12)
    const wide = (await fetch(
      `${base}/api/carts/nearby?lat=17.3850&lng=78.4867&radiusMeters=5000`,
    ).then((r) => r.json())) as {count: number};
    console.log('8) /api/carts/nearby (5000m) count:', wide.count);

    // 6. Verify ST_DWithin uses geography properly (EXPLAIN plan)
    const plan = await prisma.$queryRaw<Array<{'QUERY PLAN': string}>>`
      EXPLAIN
      SELECT id, name
      FROM carts
      WHERE is_open = TRUE
        AND ST_DWithin(
          location,
          ST_SetSRID(ST_MakePoint(78.4867, 17.3850), 4326)::geography,
          2000
        );
    `;
    console.log('9) EXPLAIN plan:\n' + plan.map((p) => '   ' + p['QUERY PLAN']).join('\n'));
  } finally {
    await prisma.$disconnect();
    server.close();
  }
}

main().catch((err) => {
  console.error('LIVE_VERIFY_FAILED:', err);
  process.exit(1);
});
