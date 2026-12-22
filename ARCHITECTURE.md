# Architecture

## Runtime

- Vite serves the React/TypeScript public page and lazily loads the `/admin` UI.
- `api/` contains Vercel Node Functions. The browser never decides a winning outcome.
- MongoDB Atlas is the system of record. A cached MongoClient connection is reused by warm serverless instances.
- A transaction atomically increments available stock, stores the unique participant spin, writes the claim record, increments the spin cap counter, and closes the contest when appropriate. MongoDB replica-set transactions are mandatory.

## Data model

| Collection | Main keys / purpose |
| --- | --- |
| `contest_settings` | String `_id` is the contest identifier; state, probability, limits, schedule, public text and claim number. `spinCount` is transactionally incremented. |
| `prizes` | Unique `{contestId, prizeId}`; configured quantity, allocated quantity, enabled state, weight, reload value and optional explicit promotion approval. Remaining is derived, never independently decremented. |
| `participants` | Unique `{contestId, participantId}`; random opaque browser ID and activity timestamps. |
| `spins` | Unique `{contestId, participantId}`; immutable outcome/result; unique partial winning-code index. |
| `claims` | Unique spin and winning-code references; claim, verification, delivery timestamps and admin notes. |
| `admin_users` | Unique username, bcrypt hash, role and active state. |
| `admin_sessions` | Signed cookie session IDs, revocation and TTL expiration. |
| `audit_logs` | Administrator action, target, safe change summary and timestamp. |
| `rate_limits` | Atomic fixed-window counters with TTL expiry; client address is HMACed before storage. |

## Spin sequence

1. Browser establishes a participant ID, stored in localStorage and an HTTP-only server-signed cookie.
2. Server checks the saved spin first, returning it idempotently if present.
3. Server checks contest status, schedule, cap and eligible stock.
4. Node crypto supplies winning probability ticket, prize-weight selection ticket and winning-code characters.
5. A Mongo transaction conditionally increments stock only while `allocated < quantity`, reserves the spin counter, inserts unique spin/claim records, and closes on exhaustion or maximum spins.
6. The wheel only animates toward the committed server result. On interrupted responses, result recovery fetches the committed record.

Unique indexes and transactional writes handle duplicate browser requests and final-prize races. Transactions may retry for transient conflicts; duplicate key collisions are resolved by returning the existing participant spin or retrying within a bounded loop.

## Defaults and deliberate scope

- Contest ID defaults to `christmas-2026`; override with `CONTEST_ID` for isolated test runs.
- Safe seed starts in `draft`, default winning probability is 0.70, reload stock is 3 × LKR 100 and 2 × LKR 159, budget cap is LKR 618.
- ChatGPT Business starts disabled and unauthorized. It is eligible only after an administrator records authorization, promotional eligibility and access duration.
- Browser recognition is intentionally lightweight. Clearing storage, another browser, or another device can participate again; this is not personal identity verification.
- A reload gift represents promotional budget exposure; actual reload delivery is performed and verified by the organizer.

## Limitations

- MongoDB transaction support and unique indexes must be available; standalone MongoDB is unsupported.
- No identity proof, OTP, device fingerprinting or cross-device deduplication is attempted.
- Deployment and production inventory setup require owner review; this code does not deploy or open a live contest.
- Public page fallback is a closed draft, not an offline spin mode.
