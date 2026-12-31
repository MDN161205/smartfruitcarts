# SmartCart — Hyperlocal Fruit Pushcarts (PWA)

Full-stack hyperlocal PWA connecting roadside pushcart fruit vendors with nearby buyers using **Next.js App Router + Tailwind CSS v4 + Leaflet.js + Supabase Realtime** and **Express + Prisma ORM + PostgreSQL/PostGIS + Gemini Flash + `node-cron`**.

## Repository Structure

```text
smartfruitcarts/
├── frontend/                  # Next.js App Router PWA
│   ├── public/                # sw.js, PNG PWA icons, illustrations
│   └── src/
│       ├── app/
│       │   ├── page.tsx                 # Role selection (Buyer vs Vendor) & +91 OTP login
│       │   ├── manifest.ts              # Dynamic PWA web manifest
│       │   ├── buyer/page.tsx           # Leaflet live map + 1-tap bargain sheet (-10% / -15%)
│       │   ├── buyer/reservation/page.tsx # 15-min countdown timer + 4-digit Pickup OTP
│       │   ├── vendor/page.tsx          # Zero-typing Voice Mic + AI preview + GPS ping + Flash Drop + Accept/Reject modal
│       │   └── voice-test/page.tsx      # Android Chrome Web Speech API diagnostic (te-IN / en-IN)
│       ├── components/        # LiveCartMap (ssr:false), BuyerMapClient, VendorDashboardClient, Toast, OnboardingClient
│       └── lib/               # api.ts, supabase.ts, demoStore.ts, mockCarts.ts, voiceParser.ts, i18n.ts
├── backend/                   # Express API + Prisma + PostGIS + Gemini Flash + node-cron
│   ├── sql/
│   │   ├── schema.sql         # Standalone runnable PostGIS schema + CHECK constraints + Realtime publication
│   │   └── seed.sql           # 12 mock pushcarts around (17.3850, 78.4867) — 10 within 2 km
│   ├── prisma/                # schema.prisma, migrations/, mock-carts.json, seed.ts
│   ├── src/
│   │   ├── routes/            # /auth, /carts, /listings, /offers, /reservations, /ai, /health
│   │   ├── middleware/        # Phone E.164 + JWT + role RBAC auth middleware
│   │   ├── services/          # flashClearance.ts (cron + Viva switch), voiceFallbackParser.ts
│   │   └── prompts/           # Gemini Flash system prompt & JSON Schema
│   └── tests/                 # Node test runner unit tests (12/12 passing)
├── scripts/verify-geo-schema.sql
├── docs/                      # android-chrome-voice-test.md, gemini-flash-voice-prompt.md
├── design/                    # Original HTML design references
├── prototype/                 # Original Vite prototype (reference)
└── docker-compose.yml         # Local postgis/postgis:16-3.4 database
```

## Exact Local Setup Commands

### 1. Configure Environment Variables
```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env.local
```
- **Using Supabase:** Use the **Session pooler** URI (`aws-0-<region>.pooler.supabase.com:5432`, `?sslmode=require`) for `DATABASE_URL` so IPv4 networks connect cleanly, and set `NEXT_PUBLIC_SUPABASE_URL` + `NEXT_PUBLIC_SUPABASE_ANON_KEY` in `frontend/.env.local` for live Realtime updates.
- **Using Local Docker PostGIS:** Run `npm run db:up`.

### 2. Database Schema & Seed (12 Pushcarts)
Run in **Supabase SQL Editor** or via `psql`:
1. Execute `backend/sql/schema.sql` (enables `postgis`, creates 5 core tables with `price_per_kg >= floor_price_per_kg`, `GIST` index, and enables Supabase Realtime on `bargain_offers` & `listings`).
2. Execute `backend/sql/seed.sql` (seeds 1 demo buyer + 12 pushcarts around `17.3850, 78.4867`).
3. Verify query plan: `psql "$DATABASE_URL" -f scripts/verify-geo-schema.sql`.

*(Or with Prisma: `npm run prisma:migrate:deploy && npm run prisma:seed`.)*

### 3. Run Backend & Frontend
```bash
npm run dev:backend      # Express API on http://localhost:4000 (+ 7:30 PM IST node-cron)
npm run dev:frontend     # Next.js PWA on http://localhost:3000
```

### 4. Verify Builds & Tests
```bash
npm run test:backend     # 12 unit tests (auth, geo radius, flash floor clamp, Tanglish AI parser)
npm run build:backend
npm run lint:frontend
npm run build:frontend
```

## API Endpoints

| Method | Endpoint | Auth | Purpose |
|--------|----------|------|---------|
| `GET` | `/api/health` | Public | API + PostGIS version status |
| `POST` | `/api/auth/request-otp` / `/verify-otp` | Public | Phone E.164 normalization & JWT issuing |
| `GET` | `/api/carts/nearby?lat&lng&radiusMeters=2000` | Public | PostGIS `ST_DWithin` + `json_agg` listings |
| `POST` | `/api/carts/ping` | `VENDOR` | Update cart `latitude`, `longitude`, `location` |
| `POST` | `/api/carts/flash-drop` | `VENDOR` | **Viva Demo Switch** — runs 7:30 PM price drop |
| `GET/POST/PATCH/DELETE` | `/api/listings` | `VENDOR` (writes) | CRUD with `price_per_kg >= floor_price_per_kg` |
| `POST` | `/api/offers` | `BUYER` | 1-tap offer (5-min expiry) |
| `POST` | `/api/offers/:id/accept` / `/reject` | `VENDOR` | Atomic `SELECT ... FOR UPDATE` accept + 4-digit OTP |
| `POST` | `/api/reservations` | `BUYER` | Atomic `SELECT ... FOR UPDATE` lock (`409` on low stock) |
| `POST` | `/api/reservations/:id/verify` | `VENDOR` | Verify 4-digit Pickup OTP & complete handoff |
| `POST` | `/api/reservations/:id/cancel` | `BUYER` | Cancel hold & atomically restore stock |
| `POST` | `/api/ai/parse-voice` | Public | Gemini Flash structured parser + Tanglish fallback |
