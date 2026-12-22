# Christmas Spin & Win 2026

A mobile-first Christmas giveaway app for a small WhatsApp audience. React/Vite/TypeScript provides the public wheel and admin UI; Vercel Node Functions use MongoDB Atlas transactions for inventory-safe spins, claims, and management. The contest seeds as **draft/closed**. No live contest is opened by setup scripts.

## Requirements

- Node.js 24.x (run `nvm use`) and npm
- MongoDB Atlas replica set or another replica-set deployment (spin allocation requires transactions)
- Vercel CLI only for local serverless-function development

## Local setup

1. Install: `npm install`
2. Copy `.env.example` to `.env`; provide a dedicated local/test MongoDB database whose name contains `local`, `dev`, or `test`.
3. Set `MONGODB_URI`, `MONGODB_DB_NAME=christmas_spin_local`, `SESSION_SECRET` (32+ random characters), `ADMIN_USERNAME`, a bcrypt `ADMIN_PASSWORD_HASH`, and `WHATSAPP_CLAIM_NUMBER`.
4. Initialize the isolated database: `npm run db:init`
5. Start Vite UI: `npm run dev`. To exercise APIs locally, use `vercel dev` after installing the Vercel CLI and configuring its local environment. A plain Vite server does not run `/api` functions.
6. Create an initial local owner account with `npm run admin:init`. Generate the bcrypt hash locally using a trusted password manager/one-time local Node script; never pass a real password on the command line or commit a hash.
7. Visit `/` for the public UI and `/admin` for the protected dashboard. Keep contest status draft/closed until settings and authorization have been reviewed.

Vite frontend-only mode displays a safe draft state; it will not invent spins or client-side winners.

## Commands

- `npm run dev` — Vite development server
- `npm run build` — frontend and serverless TypeScript checks plus optimized production bundle
- `npm run lint` — ESLint
- `npm run test:unit` — deterministic prize allocation and code tests
- `npm run test:e2e` — Playwright browser tests (install the Playwright Chromium browser first)
- `npm run test:stress` — 100-participant concurrency test; requires the local API server and a separate replica-set test database
- `npm run db:init` — idempotent, draft-only seed script; rejects database names lacking `local`, `dev`, or `test`
- `npm run admin:init` — local owner bootstrap; does not overwrite existing credentials and rejects production-like database names

## Prize defaults

- ChatGPT Business Access: one stock unit, disabled until an authorized owner explicitly confirms eligibility and duration.
- LKR 100 Normal Reload: three units.
- LKR 159 Data Reload: two units.
- Reload budget ceiling: LKR 618.
- Win chance: 70%; all selection happens server-side.

Quantities, probability, timing, contest state and claim contact are admin-configurable. Browser cookies/localStorage provide lightweight repeat protection, not proof of personal identity.

## Documents

See [ARCHITECTURE.md](ARCHITECTURE.md), [API_DOCUMENTATION.md](API_DOCUMENTATION.md), [SECURITY.md](SECURITY.md), [TEST_REPORT.md](TEST_REPORT.md), [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md), and [ADMIN_GUIDE.md](ADMIN_GUIDE.md).
