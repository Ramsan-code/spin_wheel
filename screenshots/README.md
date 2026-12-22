# Olinethra Christmas Spin & Win 2026

All screenshots use local Playwright API fixtures. The winning code, contact number, inventory and admin activity are examples. The completed screen shows a deadline closure with stock remaining.

| View | 390px before | 390px after | 1440px before | 1440px after |
| --- | --- | --- | --- | --- |
| Participant | [Original](before/participant-390.png) | [Olinethra](after/participant-390.png) | [Original](before/participant-1440.png) | [Olinethra](after/participant-1440.png) |
| Winning modal | [Original](before/winning-390.png) | [Olinethra](after/winning-390.png) | [Original](before/winning-1440.png) | [Olinethra](after/winning-1440.png) |
| Contest completed | [Original](before/completed-390.png) | [Olinethra](after/completed-390.png) | [Original](before/completed-1440.png) | [Olinethra](after/completed-1440.png) |
| Admin overview | [Original](before/admin-390.png) | [Olinethra](after/admin-390.png) | [Original](before/admin-1440.png) | [Olinethra](after/admin-1440.png) |

## Reproduction

Use Node 24 with the project dependencies and Playwright Chromium and WebKit browsers and their Linux runtime libraries installed. Run `CAPTURE=after npm run test:e2e -- --workers=3` to update the new screenshots. The comparisons use reduced motion for repeatability. Separate tests exercise normal motion with an exhausted winning prize.

The supplied PNG contains a symbol. The UI displays it unchanged alongside the Olinethra name in Plus Jakarta Sans. The unavailable card reflects the disabled prize returned by the fixture. Only enabled prizes with stock appear on an unplayed wheel.
