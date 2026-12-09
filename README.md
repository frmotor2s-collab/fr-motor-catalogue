# FR MOTOR — Katalog Motosikal & Kalkulator Ansuran

A Malaysian motorcycle catalogue with a monthly-instalment calculator and an admin panel.
The public site is in Bahasa Melayu.

- **Public site:** home, catalogue with search and filters, promotions, motorcycle detail
  pages with gallery, specifications and a loan calculator, contact page, and WhatsApp
  enquiry buttons with a pre-filled message.
- **Admin (`/admin`):** dashboard, motorcycles (CRUD, duplicate, activate/deactivate, images,
  specifications, pricing), promotions, financing plans, WhatsApp settings, site settings,
  Excel import/export with preview and rollback, users (Owner/Staff) and an audit log.

**Stack:** Next.js 16 (App Router, TypeScript), Tailwind CSS 4, Supabase (Postgres, Auth,
Storage), Lucide icons, Vercel. No paid third-party services.

## Confidentiality model (read this first)

The internal selling price and the financing rates are **never sent to a browser**.

| Data | Where it lives | Who can read it |
|---|---|---|
| Motorcycle content (name, specs, images, deposit range) | `motorcycles`, … | Public (active rows only, granted columns only) |
| Selling price | `motorcycle_prices` (separate table) | Owner only (no grant to `anon`, RLS blocks Staff) |
| Financing plans, rates, payment factors | `financing_plans`, `financing_durations.payment_factor` | Owner only |
| Imports, audit log, users | `import_*`, `audit_logs`, `profiles` | Owner only |

- The calculator posts `{motorcycleId, depositSen, months}` to `POST /api/quote`. The server reads
  the price and plan with the secret key, calculates, and returns **only** the monthly figure.
- Catalogue cards show a "from RM…/bulan" figure that is computed on the server.
- WhatsApp messages contain the motorcycle, deposit, tenure and instalment, but never the price.
- Staff accounts manage content and images. They cannot see or change prices, plans, or deposit
  rules. This is enforced in the database (RLS and triggers), not only in the UI.
- The e2e tests scan every HTML page, JS chunk, RSC payload and API response for the test price
  and rate (see [docs/TESTING.md](docs/TESTING.md)).

> **Known limitation.** Anyone can call the calculator repeatedly. With two different deposits for
> the same tenure, someone could solve for the financed amount and the rate. Coarser rounding
> (Financing plan → Pembundaran, e.g. RM1 or RM5) and the rate limits (40/min, 300/hour per
> client) make this harder, but no public instalment calculator can hide its inputs completely.

## Quick start (local)

Requirements: Node 22+, Docker, and the [Supabase CLI](https://supabase.com/docs/guides/cli).

```bash
npm install
```

```bash
supabase start
```

```bash
cp .env.example .env.local
```

Fill `.env.local` with the values printed by `supabase status`: API URL, publishable key and
secret key. Set `NEXT_PUBLIC_SITE_URL=http://localhost:3000` and a random `RATE_LIMIT_SALT`.

```bash
npm run create-admin -- you@example.com "Your Name"
```

```bash
npm run dev
```

Open http://localhost:3000 and http://localhost:3000/admin. The database starts **empty**.
There is no fake data. Add a financing plan, then motorcycles (by hand or by Excel import),
then set the WhatsApp number.

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` / `build` / `start` | Next.js |
| `npm run lint` / `typecheck` | ESLint, `tsc` |
| `npm test` | Unit tests: finance engine, import validation, xlsx round-trip |
| `npm run test:db` | Integration tests against the **local** Supabase: RLS, roles, RPCs, import commit/rollback |
| `npm run test:e2e` | Builds the app, starts it on :3100 and runs browser tests: public, admin, security, responsive |
| `npm run create-admin` | Creates an Owner account (password asked interactively) |

## Project layout

```
supabase/migrations/   database schema, RLS, functions (apply in order)
src/app/(public)/      public pages
src/app/admin/         admin login + panel (/admin/...)
src/app/api/quote      calculator endpoint (returns monthly instalment only)
src/app/api/events     anonymous WhatsApp-click counter
src/lib/finance/       exact-arithmetic loan engine (integer sen, BigInt)
src/lib/import/        Excel parsing and validation
src/lib/supabase/      clients: public (anon), server (session), service (secret, server-only)
tests/                 unit, integration, e2e
docs/                  deployment, admin guide (BM), testing, test report
```

## Documentation

- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md): Supabase production project, Vercel, environment
  variables, first admin, and checks after go-live
- [docs/PANDUAN-ADMIN.md](docs/PANDUAN-ADMIN.md): admin user guide in Bahasa Melayu (adding
  motorcycles, updating prices, Excel import)
- [docs/TESTING.md](docs/TESTING.md): how to run each test suite
- [docs/TEST-REPORT.md](docs/TEST-REPORT.md): latest test results and known limitations
