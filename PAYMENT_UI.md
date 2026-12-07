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
3. Admin before registrant login (`LOGIN_USERNAME` / `LOGIN_PASSWORD` or `PAYMENT_UI_ADMIN_*`):
   - **`PAYMENT_UI_CREATE_EVENT=1`** (default): admin **creates** a new event (orchestrator steps 1–7), sets visibility **Everyone** on that event, enables **Pay my Invoices** on `PAYMENT_UI_ROLE_NAME`, then registrant registers **only on that created event**.
   - **`PAYMENT_UI_CREATE_EVENT=0`**: uses catalog `PRECREATED_EVENT_*`; visibility **Everyone** + Pay my Invoices on that event id.
   - **`PAYMENT_UI_ADMIN_PREP=0`**: skip all admin setup.

**Support (same TEST_ENV as default MOL):**

```powershell
# Inherit TEST_ENV from shell (pipeline sets this; local default is support via env file if unset)
npm run test:payment-ui
# or explicit:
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

On **failure**, each test attaches **`console-error.txt`**, **screenshots**, and **`trace.zip`** (local and CI). Config uses `trace: retain-on-failure`.

**Pipeline:** download artifact **`payment-ui-traces-<env>-<buildId>`**, then:

```powershell
npx playwright show-trace test-results/payment-ui/admin-bootstrap-trace.zip
# or a per-test trace under test-results/payment-ui/<test-folder>/trace.zip
```

Admin **event create** failures (before test 1) save **`test-results/payment-ui/admin-bootstrap-trace.zip`**.

## CI

**Recommended (Support / QA / Hotfix):** root **`azure-pipelines.yml`** → parameter **SUITE = payment-ui** (or `both` with MOL).

Add **`PAYMENT_UI_REGISTRATION_PASSWORD`** (secret, same value) to each **Engagifii-MOL-*** group. Other Payment UI fields are in `azure-pipelines.yml`. Details: [docs/azure-devops-payment-ui-variables.md](docs/azure-devops-payment-ui-variables.md).

Preview 8 only: **`azure-pipelines-payment-ui-preview8.yml`** — group **`Engagifii-PaymentUI-Preview8`**

## Layout

Event-Decouple paths: `tests/PaymentUiTest/`, `pages/MyTransactionPaget/`, `pages/MyRegstrationtPages/`, `pages/RegistrationtProcess/`, `pages/Abstract/`, etc.

## Admin event creation (registration-ready event only)

Uses existing event type **`Conference- New`** (override `EVENT_TYPE_NAME`). No workflow, manage-type, session, or class creation — registration setup and Everyone visibility only (no registrant wizard).

| Item | Path |
|------|------|
| Orchestrator | `pages/Admin/event-creation.orchestrator.ts` |
| Spec | `tests/Admin/event-creation.spec.ts` |
| Config | `playwright.event-creation.config.ts` |
| Handoff file | `playwright/.auth/created-event-handoff.json` |

Requires admin login (`PAYMENT_UI_ADMIN_*` or `LOGIN_USERNAME` / `LOGIN_PASSWORD`).

```powershell
npm run test:event-creation:headed
```

Reuse in code: `new EventCreationOrchestrator(page).runFullSetup()` then point Payment UI at `handoff.eventUrl` / update `PRECREATED_EVENT_*`.