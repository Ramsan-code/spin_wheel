# API documentation

All successful JSON responses use `{ "data": ... }`; failures use `{ "error": { "code": "...", "message": "..." } }`. Sensitive records are never available from public endpoints. Mutations validate input, require a same-origin `Origin`/Fetch Metadata signal, and set no-store/security headers. Vercel may also apply site-wide headers in `vercel.json`.

## Public routes

| Method and route | Behavior |
| --- | --- |
| `GET /api/contest/status` | Public contest message/state, visible prize names/stock and configured public claim contact. No winner codes or participant references. Rate limited. |
| `POST /api/participant/session` | Creates or restores the signed browser participant session. Optional `participantId` is accepted only if it exists in the same contest. Sets an HTTP-only `SameSite=Lax` cookie. |
| `POST /api/spin` | Requires a valid participant cookie. Server picks and commits the outcome; same participant receives their existing spin on duplicate calls. Conflicts/closed states return 409. |
| `GET /api/spin/result` | Restores only the signed browser participant's saved result, including that participant's own winning code. |

## Admin routes

All routes below except login require a valid owner session. Mutations also require same-origin checks. Login is rate limited; sessions are signed, HTTP-only, `SameSite=Strict`, revocable and expire after 12 hours.

| Method and route | Behavior |
| --- | --- |
| `POST /api/admin/login` | Body: `{ username, password }`; generic invalid-credential response. |
| `POST /api/admin/logout` | Revokes current session and clears cookie. |
| `GET /api/admin/dashboard` | Counts, reload totals, pending/delivered counts and recent audit events. |
| `GET /api/admin/prizes` | Prize configuration plus derived remaining count. |
| `PATCH /api/admin/prizes/:id` | Partial updates for `name`, `quantity`, `enabled`, `selectionWeight`; quantity cannot go below allocated or exceed the reload budget cap. To authorize ChatGPT access, send `promotionApproval: { authorizationConfirmed: true, eligibilityConfirmed: true, accessDuration }`. |
| `GET /api/admin/winners?page=1&limit=25&q=` | Searchable/paginated winner claims with private participant reference and code. Page size clamps to 1–100. |
| `POST /api/admin/claims/verify` | Body: `{ code }`; validates and persists verified timestamp/admin identity. |
| `PATCH /api/admin/claims/:id` | Body permits `claimStatus: pending|claimed`, `deliveryStatus: pending|delivered`, `administratorNotes`; confirmation/delivery requires verified code; delivered records cannot be delivered twice. |
| `GET /api/admin/settings` | Contest settings and prize records. |
| `PATCH /api/admin/settings` | Validates status, probability, text, schedule, spin cap, and WhatsApp E.164 number. Opening requires eligible inventory and a configured contact number. |
| `GET /api/admin/export?kind=spins|winners` | Admin-only, capped CSV export; includes private records, never public. |

## Status/error codes

Common responses: `400 INVALID_REQUEST`, `401 SESSION_REQUIRED` / `ADMIN_AUTH_REQUIRED`, `403 ORIGIN_REJECTED`, `404 CODE_NOT_FOUND`, `409 CONTEST_CLOSED` / `ALREADY_DELIVERED` / `QUANTITY_CONFLICT`, `429 RATE_LIMITED`, `503 SERVICE_UNAVAILABLE`. Error messages do not include database internals.

## Operational requirements

- Configure `MONGODB_URI`, `MONGODB_DB_NAME`, `SESSION_SECRET` (32+ characters), `ADMIN_USERNAME`, `ADMIN_PASSWORD_HASH`, and `WHATSAPP_CLAIM_NUMBER` in Vercel environment settings.
- MongoDB must be an Atlas replica set for transactions. Do not expose database credentials to Vite variables.
- IDs are not credentials; participant identifiers are opaque. The browser cookie is the server-signed authorization for retrieving that participant's saved result.
