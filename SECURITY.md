# Security notes

## Controls implemented

- Server-only outcome generation using Node cryptographic randomness. Conditional MongoDB inventory updates, unique participant/spin/code indexes, transactions and majority commit protect inventory and idempotency.
- Secure winning codes use an ambiguity-reduced alphabet and a unique index; losing results have no code.
- Participant cookie is HTTP-only, signed with HMAC-SHA256, SameSite=Lax, one-year lifetime and Secure in production. localStorage stores only an opaque UUID reference.
- Admin password checks use bcrypt. Admin sessions are random server-side records with signed HTTP-only SameSite=Strict cookie, 12-hour expiry, revocation and active-user checks.
- Same-origin/Fetch Metadata guard for administrative/public mutations; generic login failures; persistent MongoDB fixed-window rate limits; IP data HMACed before storage.
- Zod schemas, maximum lengths, enum/range validation, quantity-to-allocation invariants, reload-budget cap and immutable delivered state.
- Security headers, no-store API responses, escaped CSV values, output projection and generic errors.
- ChatGPT promotion stock stays disabled and ineligible until explicit administrator authorization, promotional eligibility and access duration are confirmed.
- No names, phone numbers, OTPs, invasive fingerprinting, or public winner/code listing are collected.

## Owner responsibilities before launch

1. Set a unique random `SESSION_SECRET` of at least 32 characters and strong bcrypt password hash (cost 12+); store only in Vercel secret settings.
2. Restrict Atlas network access to the required application environment; use a least-privilege database user, TLS, backups and alerting. Do not grant public network/database access.
3. Set Vercel production environment variables independently from Preview/Development. Never use a production URI for tests or seed scripts.
4. Review the giveaway rules, eligibility, local law, taxes, and rights to promote ChatGPT Business access. Keep it disabled until authorization and terms/duration are confirmed.
5. Set and test the owner-controlled WhatsApp number, claim workflow, and delivery audit process.
6. Review CSP/font network requirements before launch. The UI currently imports Google Fonts; self-host fonts or explicitly approve Google Fonts access if strict no-third-party policy is required.
7. Consider a managed WAF/edge rate limit for broader abuse prevention. Database per-IP/session limits are useful controls, not a guarantee against distributed abuse.

## Known security limitations

- Browser IDs/cookies are lightweight participation controls and can be reset or bypassed with another browser/device. They do not prove one human/one spin.
- Rate-limit identity relies on deployment-provided `x-real-ip`/`x-forwarded-for`; verify Vercel header behavior and prevent direct origin access.
- HMACed IP rate-limit keys remain pseudonymous data and expire using MongoDB TTL; align retention with the owner's privacy policy.
- Admin MFA is not implemented. Use a unique long password, restrict dashboard access operationally, and consider identity-provider/MFA integration if risk warrants.
- This project has not undergone independent penetration testing, legal review, production traffic tests, or production secret/infrastructure review.
- Automated API stress testing must use a separate Atlas test database and dedicated contest ID. No production inventory has been contacted by these checks.
