// One-shot script to apply backend/sql/schema.sql and backend/sql/seed.sql
// against the live DATABASE_URL configured in backend/.env.
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import {PrismaClient} from '@prisma/client';

dotenv.config({path: path.resolve(import.meta.dirname, '..', '.env')});

const prisma = new PrismaClient();

function splitSqlStatements(sql: string): string[] {
  const statements: string[] = [];
  let current = '';
  let inDollarQuote = false;
  let inSingleQuote = false;
  let i = 0;

  while (i < sql.length) {
    if (!inSingleQuote && !inDollarQuote && sql[i] === '-' && sql[i + 1] === '-') {
      while (i < sql.length && sql[i] !== '\n') i++;
      continue;
    }
    if (!inDollarQuote && sql[i] === "'") {
      inSingleQuote = !inSingleQuote;
      current += sql[i++];
      continue;
    }
    if (!inSingleQuote && sql[i] === '$' && sql[i + 1] === '$') {
      inDollarQuote = !inDollarQuote;
      current += '$$';
      i += 2;
      continue;
    }
    if (!inSingleQuote && !inDollarQuote && sql[i] === ';') {
      const trimmed = current.trim();
      if (trimmed.length > 0) statements.push(trimmed);
      current = '';
      i++;
      continue;
    }
    current += sql[i++];
  }

  const tail = current.trim();
  if (tail.length > 0) statements.push(tail);
  return statements;
}

async function run() {
  // Check existing extensions and search_path (important on Supabase where postgis lives in `extensions`)
  const exts = await prisma.$queryRaw<Array<{extname: string; schema: string; extversion: string}>>`
    SELECT e.extname, n.nspname AS schema, e.extversion
    FROM pg_extension e
    JOIN pg_namespace n ON n.oid = e.extnamespace
    WHERE e.extname IN ('postgis', 'pgcrypto');
  `;
  const sp = await prisma.$queryRaw<Array<{search_path: string}>>`SHOW search_path;`;
  console.log('Existing extensions:', exts);
  console.log('search_path:', sp[0]?.search_path);

  const schemaPath = path.resolve(import.meta.dirname, '..', 'sql', 'schema.sql');
  const seedPath = path.resolve(import.meta.dirname, '..', 'sql', 'seed.sql');

  const schemaStmts = splitSqlStatements(fs.readFileSync(schemaPath, 'utf-8'));
  console.log(`1) Applying schema.sql (${schemaStmts.length} statements)...`);
  for (let idx = 0; idx < schemaStmts.length; idx++) {
    const stmt = schemaStmts[idx];
    try {
      await prisma.$executeRawUnsafe(stmt);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (/CREATE EXTENSION.*postgis/i.test(stmt) && /spatial_ref_sys/i.test(msg)) {
        console.log(`   [${idx + 1}] Skipping CREATE EXTENSION postgis (Supabase manages spatial_ref_sys; checking existing extension)`);
        continue;
      }
      console.error(`   [${idx + 1}] Failed SQL:\n${stmt.slice(0, 200)}`);
      throw err;
    }
  }
  console.log('   schema.sql applied OK.');

  const seedStmts = splitSqlStatements(fs.readFileSync(seedPath, 'utf-8'));
  console.log(`2) Applying seed.sql (${seedStmts.length} statements)...`);
  for (let idx = 0; idx < seedStmts.length; idx++) {
    await prisma.$executeRawUnsafe(seedStmts[idx]);
  }
  console.log('   seed.sql applied OK.');

  const postgis = await prisma.$queryRaw<Array<{version: string}>>`SELECT PostGIS_Version() AS version;`;
  const tables = await prisma.$queryRaw<Array<{table_name: string}>>`
    SELECT table_name FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_name IN ('users', 'carts', 'listings', 'bargain_offers', 'reservations')
    ORDER BY table_name;
  `;
  const counts = await prisma.$queryRaw<Array<{carts: bigint; listings: bigint; users: bigint}>>`
    SELECT
      (SELECT COUNT(*) FROM users) AS users,
      (SELECT COUNT(*) FROM carts) AS carts,
      (SELECT COUNT(*) FROM listings) AS listings;
  `;
  const gist = await prisma.$queryRaw<Array<{indexname: string}>>`
    SELECT indexname FROM pg_indexes
    WHERE schemaname = 'public' AND tablename = 'carts' AND indexdef ILIKE '%USING gist%';
  `;

  console.log('PostGIS Version:', postgis[0]?.version);
  console.log('Core Tables:', tables.map((t) => t.table_name).join(', '));
  console.log('GIST Indexes:', gist.map((g) => g.indexname).join(', '));
  console.log('Counts:', {
    users: Number(counts[0].users),
    carts: Number(counts[0].carts),
    listings: Number(counts[0].listings),
  });
}

run()
  .catch((err) => {
    console.error('Migration/seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
