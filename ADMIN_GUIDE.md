# Administrator guide

## First access

1. The dashboard is at `/admin`; only server-authenticated admin sessions can read protected API data.
2. Local/test owner bootstrap is `npm run admin:init`, with `ADMIN_USERNAME` and a bcrypt `ADMIN_PASSWORD_HASH`. Do not reuse the example hash. Production account setup must be a reviewed one-time operations step; the bootstrap script blocks production-like names.
3. Sign-in uses a 12-hour HTTP-only SameSite=Strict cookie. Sign out revokes the stored session.

## Before opening

- Visit **Contest settings** and set the giveaway name/message, probability (default 70%), optional start/end times, optional maximum spins, and WhatsApp E.164 claim number.
- Visit **Prize inventory**. Quantities may not fall below already allocated units; all reload quantity changes are checked against the configured LKR 618 reload budget.
- ChatGPT Business starts disabled. Only if the owner confirms the access rights, promotional eligibility and duration should the admin use **Confirm promotional authorization**, then enable it. Do not promise access before those checks.
- The public spin button is available only in the open state. Opening is blocked without eligible stock and a valid WhatsApp claim contact.

## Monitoring and claims

- Overview shows spins, winners, unsuccessful outcomes, remaining stock, reload budget exposure, pending deliveries, and recent audited actions.
- Winner records are paginated and searchable. Export winners or all spins as CSV; downloads include private records and should be handled securely.
- When a participant contacts the configured WhatsApp number, enter the winning code and select **Verify code**. Then mark the claim **Claimed** and only after actual delivery mark it **Delivered**. A code is required before either status update; repeated delivery is rejected.
- Do not ask participants for phone numbers on the game page. Message contents are prefilled; a participant chooses whether to send them.
- Keep notes factual and minimal; avoid storing unnecessary personal data.

## Contest controls

- **Pause** temporarily stops new spins; resume/open requires eligible inventory and a claim number.
- **Close** is terminal for new spins and requires a confirmation. Existing results remain retrievable to the signed participant.
- The system closes automatically at prize exhaustion, spin cap, or deadline. Review the closure reason and audit trail.
- Changing quantities or toggling promotions immediately affects public availability and server selection. Never use the dashboard to promise a prize already allocated.
