# Payment UI — Preview 8 (Event-Decouple suite)

Playwright suite migrated from **Event-Decouple** (`feature/payment-ui-preview8`). It runs **alongside** the existing MOL **event-payment-check** tests; configs do not overlap.

## Run locally

1. Copy `env/preview8.env.example` → `env/preview8.env` and set registrant + event values (never commit `env/preview8.env`).
2. Optional overrides: `env/payment-ui/preview8.env`.

```powershell
# Windows
.\scripts\payment-ui-preview8-headed.ps1

# Headless
$env:TEST_ENV = "preview8"
npx playwright test -c playwright.payment-ui.config.ts --workers=1
```

## CI

Create an Azure DevOps pipeline from **`azure-pipelines-payment-ui-preview8.yml`** (manual trigger). Variable group: **`Engagifii-PaymentUI-Preview8`** (see comments in that file).

## Layout

Same paths as Event-Decouple: `tests/PaymentUiTest/`, `pages/MyTransactionPaget/`, `pages/MyRegstrationtPages/`, `pages/RegistrationtProcess/`, `pages/Abstract/`, etc.

MOL tests remain under `tests/events/event-payment-check.spec.ts` and root `playwright.config.ts`.