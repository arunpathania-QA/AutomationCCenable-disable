# Payment UI (Event-Decouple suite)

Playwright suite migrated from **Event-Decouple** (`feature/payment-ui-preview8`). It lives **next to** MOL **event-payment-check** — different config, pages, and login (registrant vs MOL admin), but the same **TEST_ENV** switch pattern.

## How it fits this repo

| | **event-payment-check** (MOL) | **Payment UI** |
|---|---|---|
| Config | `playwright.config.ts` | `playwright.payment-ui.config.ts` |
| Tests | `tests/events/event-payment-check.spec.ts` | `tests/PaymentUiTest/payment-ui-preview8.spec.ts` |
| Env files | `.env` + `.env.qa` / `.env.hotfix` | `env/<TEST_ENV>.env` (+ optional `env/payment-ui/<TEST_ENV>.env`) |
| Login | `LOGIN_USERNAME` / `LOGIN_PASSWORD` (MOL) | `PAYMENT_UI_REGISTRATION_EMAIL` / `PAYMENT_UI_REGISTRATION_PASSWORD` |
| Session | One shared MOL page, **4 tests × N events** | One shared registrant page, **7 tests** (1 registration + 6 payment matrix cases) |
| Reports | `reports/html`, `reports/junit/results.xml` | `reports/payment-ui/<env>/html`, `reports/payment-ui/<env>/junit/results.xml`, `qa-report.html` |

**Why you previously saw only one test:** the migrated suite used a single `test()` with many `test.step()` calls. Playwright’s HTML and Azure JUnit reporters count **tests**, not steps. The suite is now split the same way as MOL: one Playwright test per matrix case (`TC-PAY-UI-REG-001`, `PV-*`), serial `describe`, shared handoff.

## Run locally

1. Copy `env/<TEST_ENV>.env.example` → `env/<TEST_ENV>.env` (never commit `env/*.env`).
2. Set `PAYMENT_UI_REGISTRATION_PASSWORD` and event fields (`PRECREATED_EVENT_*`).

**Support (same TEST_ENV as default MOL):**

```powershell
npm run test:payment-ui
# or
npm run test:payment-ui:support
npm run test:payment-ui:headed
```

**QA / Hotfix / Preview 8:**

```powershell
npm run test:payment-ui:qa
npm run test:payment-ui:hotfix
npm run test:payment-ui:preview8
npm run test:payment-ui:preview8:headed
```

View report:

```powershell
# After support run:
npm run test:report:payment-ui
# Or: npx playwright show-report reports/payment-ui/preview8/html
```

## CI

**Recommended (Support / QA / Hotfix):** root **`azure-pipelines.yml`** → parameter **SUITE = payment-ui** (or `both` with MOL).

Add to the same **Engagifii-MOL-*** variable group for that environment:

- `PAYMENT_UI_REGISTRATION_EMAIL`, `PAYMENT_UI_REGISTRATION_PASSWORD` (secret)
- `PAYMENT_UI_PARTICIPANT_MATCH`, `PAYMENT_UI_FINANCE_ORG_NAME`
- Optional: `PRECREATED_EVENT_KEY`, `PRECREATED_EVENT_NAME`, `PRECREATED_EVENT_ID`, `PAYMENT_UI_PUBLIC_PAYMENT_URL`

Preview 8 only: **`azure-pipelines-payment-ui-preview8.yml`** — group **`Engagifii-PaymentUI-Preview8`**

## Layout

Event-Decouple paths: `tests/PaymentUiTest/`, `pages/MyTransactionPaget/`, `pages/MyRegstrationtPages/`, `pages/RegistrationtProcess/`, `pages/Abstract/`, etc.