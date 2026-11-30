# Engagifii MOL – Event Payment Check (Playwright)

Automated checks for the **MOL user** in the AASB Support workspace:

1. **MOL Event Registration** – open Events > All Events > **2026-2027 ACSBA Membership**, run the full 5-step
   registration wizard and submit it. **Every run creates a new registration** – see "Every run registers afresh".
2. **My Registrations – Verify Registration Details and Payment Options** – search by Group ID, check the
   Group ID / Registration ID / invoice number are in the same row, open the Registration Details and confirm
   **Complete Payment** is **not** shown.
3. **My Registrations – Verify Invoice and Record Payment** – open the invoice from that same row and confirm
   **Record Payment** is **not** shown.
4. **My Transactions – Search Invoice and Verify Record Payment** – open My Transactions, type the stored
   invoice number into the **Search ID** textbox, open the matching invoice, and confirm **Record Payment**
   is **not** shown (an independent check).

> The tests never create events, event types, workflows, sessions or classes.

### Events covered

The same four tests run once for each event listed in `utils/events.ts`, in this order, in the **same browser
session** (one login):

| Order | Event | Key |
|---|---|---|
| 1 | `2026-2027 ACSBA Membership` | `acsba` |
| 2 | `2026-27 AAAA Membership` | `aaaa` |

- **Each event has its own data.** Group ID, Registration ID, invoice number, the "already submitted" guard and the
  state files (`.auth/last-run-registration-<key>.json`, `.auth/pending-registration-<key>.json`) are separate.
  An event's tests only ever use that event's registration; nothing is shared or reused between events.
- **The second event continues from the page the first event left open** and moves with the application's menus
  (no new login, no new browser). Any leftover tab (for example an invoice tab) is closed first.
- **One fresh registration per event per run.** Register is clicked once per event and never retried.
- **If an event's registration fails, its other three tests are skipped.** The other event does not use its data.
  Playwright then starts a fresh worker for the remaining tests, which means one more visible login.
- **To add an event**, add one line to `EVENTS` in `utils/events.ts`. Nothing else has to be copied.
- `verifyNameInRegistrationRow` (in `utils/events.ts`) additionally checks that the event's name is shown in the
  My Registrations row. It is on for AAAA and off for ACSBA, whose checks are unchanged.
- The HTML report shows two groups of four tests, named `Event Payment Check - <event name>`. Each test also has an
  `event` note.
- The `.auth/last-run-registration.json` from before this change is not used any more and is left untouched.

### Every run registers afresh (important)

Submitting the registration wizard creates a **real registration**, and `npm run test:mol` does this **on every
run, once for each event**. Nothing from an earlier run is reused: the Group ID, Registration ID and invoice number
used by tests 2–4 of an event are the ones created by test 1 of that event in the same run.

- Inside one run, **Register** is clicked once per event and never retried.
- `.auth/last-run-registration-<key>.json` (git-ignored) only records what the current run did for that event. If a
  run is interrupted after **Register** was clicked, the next run mentions it in the report so you can check My
  Registrations.
- The older `.auth/registration-state.json` is no longer read or changed by the tests.
- Each run needs a participant that is still eligible in step 2 of the wizard.

---

## 0. Environments (Support, QA, Hotfix) and Azure DevOps

One codebase, three environments. Every environment uses the same three variable names:
`BASE_URL`, `LOGIN_USERNAME`, `LOGIN_PASSWORD`. The environment is selected with `TEST_ENV`
(`support` is the default, `qa`, `hotfix`). **`LOGIN_USERNAME` and `LOGIN_PASSWORD` are the same in all three
environments; only `BASE_URL` differs.**

| Environment | `BASE_URL` (the only allowed host) | Local run | Local settings | Azure DevOps variable group | State folder |
|---|---|---|---|---|---|
| Support (default) | `https://aasb.engagifii-support.com/` | `npm run test:mol` or `npm run test:mol:support` | `.env` (URL + shared credentials) | `Engagifii-MOL-Support` | `.auth/` (unchanged) |
| QA | `https://aasb.engagifii-qa.com/` | `npm run test:mol:qa` | `.env.qa` (one line: `BASE_URL=...`), credentials from `.env` | `Engagifii-MOL-QA` | `.auth/qa/` |
| Hotfix | `https://aasb.engagifii-hotfix.com/` | `npm run test:mol:hotfix` | `.env.hotfix` (one line: `BASE_URL=...`), credentials from `.env` | `Engagifii-MOL-Hotfix` | `.auth/hotfix/` |

- Local files: create `.env.qa` and `.env.hotfix` yourself, each with just the one `BASE_URL` line (see `.env.example`).
  Do not copy the credentials into them.
- **QA and Hotfix can never run against Support.** They never fall back to the Support URL: a missing `BASE_URL`, or a
  `BASE_URL` whose host is not the selected environment's host (for example the Support URL from `.env` while
  `TEST_ENV=qa`), stops the run with an error while the Playwright configuration loads - before any browser is started.
  The Azure pipeline repeats the host check before the tests (`scripts/check-azure-variables.js`).
- Values already in the process environment (Azure DevOps) are never overwritten by a file.
- Registration state (last-run, pending, previous and recovered files) is read and written only in the selected
  environment's folder, so IDs of one environment are never used in another. Existing Support files stay where they are.
- Local runs are headed. On an Azure DevOps agent (`TF_BUILD` is set) or with `CI=true` the browser is headless;
  `HEADLESS=true|false` overrides either default.
- The run prints the environment name and the host only - never the user name or password.

### Azure DevOps pipeline (`azure-pipelines.yml`)
Manual only (no commit or pull-request triggers, because every run creates real registrations).
Parameters: **ENV** (support / qa / hotfix, default support) and **SUITE** (`mol` | `payment-ui` | `both`, default `mol`).
Agent: **Microsoft-hosted** `ubuntu-24.04` (no self-hosted pool).
Steps: Node 22, `npm ci`, Playwright Chromium, `typecheck`, then either `npm run test:mol`, `npm run test:payment-ui`, or both
depending on **SUITE**. JUnit, HTML reports and test artifacts are published even when tests fail.

For **payment-ui** or **both**, add to the same MOL variable group: `PAYMENT_UI_REGISTRATION_EMAIL`,
`PAYMENT_UI_REGISTRATION_PASSWORD` (secret), `PAYMENT_UI_PARTICIPANT_MATCH`, `PAYMENT_UI_FINANCE_ORG_NAME`, and
optional `PRECREATED_EVENT_*`. See [PAYMENT_UI.md](./PAYMENT_UI.md).

Setup (once):
1. Pipelines > Library > create the variable groups `Engagifii-MOL-Support`, `Engagifii-MOL-QA`, `Engagifii-MOL-Hotfix`, each with
   `BASE_URL`, `LOGIN_USERNAME` and `LOGIN_PASSWORD`. `LOGIN_USERNAME` and `LOGIN_PASSWORD` hold the SAME values in all
   three groups; `BASE_URL` is the environment's own URL (table above). Lock (secret) **both** `LOGIN_USERNAME` and
   `LOGIN_PASSWORD`: Azure DevOps prints non-secret values of a script step's `env:` block in the log.
2. Pipelines > New pipeline > choose the repository > Existing Azure Pipelines YAML file > `azure-pipelines.yml`.
3. Run pipeline: choose **ENV** and **SUITE** (use **payment-ui** for the registrant card suite only). The first run asks to permit each variable group.
4. Artifact retention is set per project (Project settings > Pipelines > Settings > Retention) and applies to all
   published artifacts; the Tests tab keeps JUnit results by the project's test retention.

---

## 1. One-time setup

You need [Node.js](https://nodejs.org) (version 20 or newer; the pipeline uses Node 22).

Open a terminal in this folder (`EngagifiiMOLPaymentCheck`) and run:

```bash
npm install
npx playwright install chromium
```

## 2. Add your login details

1. Open the file **`.env`** in this folder (if it does not exist, copy `.env.example` and rename the copy to `.env`).
2. Fill in the MOL user's details and **save the file** (Ctrl+S):

```text
BASE_URL=https://aasb.engagifii-support.com/
LOGIN_USERNAME=<MOL username>
LOGIN_PASSWORD=<MOL password>
```

- Use the **MOL** workspace only – not the Admin workspace or Admin login.
- `.env` is ignored by git, so it will not be uploaded. Never paste it into chat, email or code.
- Your password is not printed, and it is not recorded in screenshots, videos or traces
  (see "How login works" below).

## 3. Run the tests

| What you want | Command |
|---|---|
| Check the code compiles | `npm run typecheck` |
| Run the MOL tests for **both events** with the browser visible (recommended) | `npm run test:mol` (same as `npm run test:mol:both`) |
| Run only **2026-2027 ACSBA Membership** (creates one registration) | `npm run test:mol:acsba` |
| Run only **2026-27 AAAA Membership** (creates one registration) | `npm run test:mol:aaaa` |
| Run both events in QA / Hotfix / Support | `npm run test:mol:qa` / `npm run test:mol:hotfix` / `npm run test:mol:support` |
| **Payment UI** suite (registrant login, 7 serial tests — see [PAYMENT_UI.md](./PAYMENT_UI.md)) | `npm run test:payment-ui` (Support) / `npm run test:payment-ui:preview8:headed` |
| Run everything headed, one worker | `npm run test:headed` |
| Run everything without opening a browser window | `npm test` (or `HEADLESS=true npm run test:mol`) |
| Open the HTML report | `npm run test:report` |

The four tests of an event run **in order** and share that event's Group ID, Registration ID and invoice number in
memory. If an event's registration test fails or is blocked, that event's later tests are skipped on purpose.

## 4. Reading the results

- `npm run test:report` opens the HTML report (stored in `reports/html`).
- Every step is listed. The report also shows notes such as the Group ID, Registration ID, the search boxes
  found on each page, and any **limitation** (a search the application does not offer).
- Every test carries screenshot evidence (login, All Events, event details, wizard steps, registration complete,
  My Registrations, invoice, My Transactions). On failure the failing test also gets a screenshot of every open tab
  and a trace (open it from the report, or with `npx playwright show-trace`).

## 5. How login works

All four tests run in **one visible Chromium window, one browser context and one page**
(`fixtures/base.fixture.ts`). Nothing is closed or recreated between tests.

1. Before Test 1 starts, the shared page opens the MOL login page, types the username and password from `.env`,
   clicks **LOG IN** and waits for the MOL home page. This happens **once per run**.
2. The tests then carry on from the page the previous test left behind and move around with the application's
   own menus. There is no second login and no reload between tests (the only reload is the invoice page's
   one-time recovery from a loading hang).
3. Invoices open in a new tab of the **same** browser context, which is closed again afterwards.
4. The window stays open until the last test has finished.

Credentials and recordings:
- Login happens in a context that Playwright does not record, and tracing is started only **after** login, so the
  typed password never ends up in a trace or the HTML report. Login errors are shown as a cleaned first line.
- Because the context is shared, Playwright's automatic per-test video is not available. On a **failure** the
  report gets a screenshot of every open tab and a trace of that test. Passing tests carry only the evidence
  screenshots described above.
- The visible window is the default locally. On a CI agent (Azure DevOps) the browser is headless automatically;
  `HEADLESS=true|false` overrides either default.
- No login is saved on disk any more. `.auth/mol-user.json` and `.auth/login-success.png` from older runs are no
  longer used.

The login page is a separate identity site. Its address is **not** hardcoded; the code simply follows the redirect
from the workspace. The tests check that the browser comes back to the MOL workspace host.

The project uses the standard Chrome browser identity because the Engagifii login page shows
"please use Chrome or Firefox" (and no form) to the default headless test browser.

## 6. Project layout

```text
tests/events/event-payment-check.spec.ts   The four tests, defined once and run for every event
utils/events.ts                            The list of events (key, name) - add a line to add an event
pages/login/login.page.ts                  Login (identity page) and home-page check
pages/events/event-registration.page.ts    Events > All Events > event > 5-step wizard
pages/registration-detail/                 Registration detail + "Complete Payment" check
pages/my-registrations/                    My Registrations: search Group ID, matching row, open details / invoice
pages/my-transactions/                     My Transactions: Search ID textbox, open the matching invoice
pages/invoice/invoice.page.ts              Invoice page + "Record Payment" check (used by both paths)
fixtures/base.fixture.ts                   The shared browser/context/page, the one login, failure evidence, page objects
utils/browser-settings.ts                  Browser identity, viewport, timeouts, HEADLESS switch
utils/evidence.ts                          Screenshot attachments for the HTML report
utils/test-data.ts                         ACSBA event name, ID patterns, per-event in-memory store
utils/registration-state.ts                Record of the current run's registration per event (.auth/)
utils/env.ts                               Reads .env (BASE_URL, LOGIN_USERNAME, LOGIN_PASSWORD)
playwright.config.ts                       One worker, no retries, timeouts, headed by default, HTML report
```

## 7. Other environments later

Set `TEST_ENV=staging` (for example) and create `.env.staging`; its values are read first and `.env`
fills in the rest.

## 8. Safety rules built into the tests

- The Register button is clicked **once** and never retried. If the registration page does not open afterwards,
  the test stops and tells you to check My Registrations before running again.
- A participant is picked dynamically (first participant with an enabled checkbox); no names, IDs or invoice
  numbers are hardcoded.
- **Step 5 needs a Billing Contact.** The Register button stays disabled until the Finance Contact's
  "Billing Contact" dropdown has a value, and that list can load slowly (or stay empty, offering only "Add Member").
  On the **same step**, the test ticks the acknowledgement, waits for Register, picks the first billing contact if
  there is one, and otherwise waits 15 s, **refreshes the page**, and tries again (up to 3 refreshes). The wizard is
  never cancelled or restarted, and nothing is submitted while doing this. If Register is still disabled after the
  last refresh, no special "stopped" message is raised; the normal flow continues unchanged (the submit step
  then fails on the disabled Register button instead of clicking it). The test never adds members or billing
  contacts itself.
- **After Register: slow answers and recovery.** The test waits up to 3 minutes (`MOL_POST_SUBMIT_TIMEOUT_SEC`,
  30–180, default 180) for the registration detail page, adding a report note every 30 s about what the page shows.
  Register is never clicked a second time. If the page still has not opened, the test looks in My Registrations
  (read-only: "Search Event", then the row showing both the event name and the participant that was submitted,
  ignoring any Group ID saved by an earlier run). Exactly one such row is taken as this submission's registration
  (marked `recovered` in the report and in `.auth/last-run-registration-<key>.json`, and the pending marker is
  cleared). If there is none, several, or the row cannot be read, nothing is chosen: the pending marker
  `.auth/pending-registration-<key>.json` is kept, the test fails as an **UNCONFIRMED SUBMISSION** and that event's
  remaining tests are skipped. When a different earlier record is replaced, it is first copied to
  `last-run-registration-<key>.previous.json`.
- **Registration ID comes from the Registrant List.** The ID is read from the Registrant List table cell, never from
  the first matching text on the page: the breadcrumb at the top can still show the previously viewed registration
  (it showed ACSBA's ID on the AAAA page). Test 1 also checks that the IDs differ from the other event's.
- **Earlier unconfirmed submission is recovered first.** If `.auth/pending-registration-<key>.json` exists at the
  start of Test 1, My Registrations is searched (read-only; "Search Event" + "Search Registrant", ignoring known
  Group IDs) before anything new is submitted. A single match is saved to
  `.auth/recovered-registration-<key>-<groupId>.json` (the event's last-run file is not touched) and the pending
  marker is cleared; otherwise the marker stays and the report says why.
- **Step 1 - Overview:** Step 1 heading → content loaded → Next visible → Next checked for "enabled" up to 6 times,
  5 s apart → ONE click → Step 2 heading. Next is never clicked twice. If it never becomes enabled (or Step 2 does
  not appear) the test stops with a clear message and a screenshot; nothing is submitted.
- Every wizard interaction waits for the element, then for it to be enabled, then clicks, then waits for the next
  step's heading (error messages name the element that did not load). The only fixed pause is the deliberate 15 s
  before a Step 5 refresh.
- The application and its identity site are sometimes slow, so the waits are generous (login form 120 s, login
  redirect 90 s, every check up to 30 s). If the login redirect stalls, the workspace is opened once more and the
  login is repeated at most once.
- "Complete Payment" and "Record Payment" are checked only after the page has fully loaded, so a page that has not
  rendered yet cannot cause a false pass.

## 9. What the live application really offers (confirmed by inspection)

- **My Registrations** has search boxes `Search Registration ID`, `Search Group ID`, `Search Event`,
  `Search Registrant`, `Search Registered By` and `Search Invoices`. Each result row holds the Registration ID link,
  the Group ID link and the invoice link (for example `Inv 1000…`).
- **My Transactions** uses a textbox whose placeholder is **`Search ID`**. `Search Invoices` is a My Registrations
  field and is not the search box on this page. The test does this:

  1. Navigate to My Area → My Transactions.
  2. Locate the `Search ID` textbox.
  3. Enter the invoice number stored from the matching My Registrations row.
  4. Verify the matching invoice result (exactly one record, and the displayed number matches).
  5. Open that invoice (it opens in a new tab).
  6. Verify **Record Payment** is absent.

  The page does not show the Group ID or Registration ID, so the invoice is found by that stored invoice number.
- The Registration ID link opens a "single" Registration Details page that shows the Registration ID and status but
  **not** the Group ID. The Group ID link opens the "group" page, which shows both. The tests check both pages.
- Invoices open in a **new tab (popup)**; the code detects this at run time and also copes with the same tab.
- The invoice page can occasionally hang while loading. The test reloads it once (a read-only action) before failing.
- The "Record Payment" and "Complete Payment" checks look for a button, link, menu item or any visible text with that
  name. The MOL user has no such element, so they could not be compared against the real button; the checks only run
  after the page has fully loaded.
