# Test report

## Executed in this workspace

- `npm run build` — passed after final UI/API/Tailwind changes; TypeScript checked React and API functions and Vite emitted split admin/public assets. Main JS is 400.25 kB raw / 131.78 kB gzip; admin JS is 18.46 kB / 5.64 kB gzip.
- `npm run test:unit` — passed: 6 tests cover disabled promotional prize eligibility, weighted selection, sold-out stock, default reload caps/LKR 618 budget, exactly one approved business prize, winning-code format, and invalid ticket rejection.
- `npm run lint` — passed with no errors or warnings.
- `npm run test:e2e` — 12 passed; both Chromium mobile emulation and desktop projects passed win, loss, restore, admin auth-gate, screenshot and responsive/reduced-motion checks.
- `npm audit --omit=dev` and `npm audit` — both reported zero vulnerabilities after removing the advisory-bearing Vercel type package.

## Added but not yet verified here

- `npm run test:stress` — 100 participant sessions, duplicate request idempotency, exact inventory ceilings, unique codes, LKR 618 reload budget, and auto-close. Requires a local Vercel API server configured with the same `CONTEST_ID` and an isolated MongoDB replica-set test database. It intentionally refuses remote URLs and any DB name not containing `test`, `local` or `dev`.

## Not run / not claimed

- Concurrent database integration, production/Atlas tests, manual admin claim-delivery tests, accessibility audit, browser matrix beyond the defined Playwright projects, and full 100-user end-to-end stress have not been executed.
- Reference screenshots captured by Playwright: [screenshots/christmas-spin-chromium-desktop.png](screenshots/christmas-spin-chromium-desktop.png) and [screenshots/christmas-spin-chromium-mobile.png](screenshots/christmas-spin-chromium-mobile.png).
- No production database, production prizes, or live Vercel environment was used. The 100-participant MongoDB concurrency suite remains unexecuted because no isolated test URI was configured.

Current test evidence does not justify a production GO recommendation until isolated-database concurrency tests, production configuration review, claim/delivery checks and owner authorization are complete.
