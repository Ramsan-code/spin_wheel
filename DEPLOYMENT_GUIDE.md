# Deployment guide

## Safe local validation

1. Run `nvm use` and `npm ci` with Node.js 24.x. Use a MongoDB replica-set test database named with `local`, `dev` or `test`; set the variables in `.env.example` in `.env`.
2. Run `npm run db:init`, then `npm run admin:init`. Seed scripts preserve existing records and refuse production-like database names. The contest remains draft.
3. Run `npm run build`, `npm run lint`, `npm run test:unit`, and `npm run test:e2e`. Install Playwright's Chromium first. For serverless API requests use Vercel CLI `vercel dev`; Vite alone serves no API routes.
4. Run concurrency tests only against a separate isolated replica-set database. Set the same `CONTEST_ID` and `TEST_CONTEST_ID`, `MONGODB_TEST_URI`, `MONGODB_TEST_DB_NAME`, and localhost `TEST_BASE_URL`. Verify cleanup.

## Vercel setup

1. Create a Vercel project connected to this repository; keep production deployment protected/preview until owner sign-off.
2. Configure build command `npm run build`, output directory `dist`, framework Vite. Vercel discovers 12 functions under `api/`. The dashboard, winners and export endpoints share `api/admin/[report].ts`. Keep helpers in underscore-prefixed directories. The `api/tsconfig.json` entry inherits the NodeNext settings checked by `npm run build`.
3. Create an Atlas database user with only required database access, TLS, backups and network restrictions for the serverless deployment. Atlas transactions require a replica set.
4. Add required variables to Vercel Environment Variables with separate Development, Preview and Production scopes:
   - `MONGODB_URI`
   - `MONGODB_DB_NAME`
   - `SESSION_SECRET` (random 32+ characters)
   - `ADMIN_USERNAME`
   - `ADMIN_PASSWORD_HASH` (bcrypt, cost 12+)
   - `WHATSAPP_CLAIM_NUMBER` (E.164 digits, optional leading `+`)
   - `CONTEST_ID` (defaults to `christmas-2026`)
5. Create database indexes and the draft contest using a reviewed non-production seed process. Production initialization is intentionally not automated; apply reviewed migrations and create the owner through a one-time secure operations procedure.
6. Verify public status says draft/closed; verify `/admin` credentials, settings, prize stock, logs, security headers, WhatsApp link and a full claim/delivery run in Preview with isolated inventory.
7. Check CSP with browser devtools. Fonts currently load from Google Fonts; approve those origins or self-host fonts.
8. Confirm legal terms, promotional rights, claim timing and delivery capacity. ChatGPT Business remains disabled until owner authorization/eligibility/duration is recorded.
9. Have the owner review costs, budgets and final production environment diff. Only then deploy production. Opening/resuming the giveaway is a separate explicit admin action and owner approval.

## Rollback and incidents

- Vercel deployment rollback does not roll back committed spins; MongoDB is authoritative.
- To stop new participation, pause/close through the dashboard or disable the API deployment. Existing participants can retrieve their own committed results while the API remains available.
- Never delete/reseed production prize or spin records to repair a deployment. Preserve audit logs and use a reviewed corrective migration.
- Monitor Vercel function errors, MongoDB transaction conflicts/latency, rate-limit counts and remaining stock. Back up before owner-approved data changes.

## Checklist

- [ ] Build/lint/unit/browser tests passed and stress test verified on isolated replica set
- [ ] Production URI/database and credentials independently reviewed; no secrets committed
- [ ] Atlas access restricted; backups and transaction support confirmed
- [ ] Admin login, CSRF, headers, claim verification and duplicate-delivery prevention tested
- [ ] Reload counts, LKR 618 cap, probability and authorized business access confirmed
- [ ] Deadline, WhatsApp number, public rules and applicable giveaway terms confirmed
- [ ] Contest is still draft/closed; owner explicitly authorizes production rollout and opening
