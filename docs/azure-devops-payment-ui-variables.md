# Payment UI — Azure DevOps variables (Support / QA / Hotfix)

Registrant, event, and finance org are **the same** on Support, QA, and Hotfix. Those values are defined in **`azure-pipelines.yml`** (not in each variable group).

**`BASE_URL`**, **`LOGIN_USERNAME`**, **`LOGIN_PASSWORD`**, and **`PAYMENT_UI_REGISTRATION_PASSWORD`** come from each **Engagifii-MOL-*** variable group.

The pipeline YAML also sets **`PAYMENT_UI_CREATE_EVENT=1`** (admin creates a new event before registration). If admin login is missing from the Payment UI test step, the run **falls back** to catalog **`2026-2027 Policy Pipeline`** (`PRECREATED_EVENT_*` in YAML).

## One-time: add to each MOL variable group

In **Engagifii-MOL-Support**, **Engagifii-MOL-QA**, and **Engagifii-MOL-Hotfix**:

| Variable | Value |
|----------|--------|
| `BASE_URL` | Already set for MOL (support / qa / hotfix host) |
| `PAYMENT_UI_REGISTRATION_PASSWORD` | **Same secret on all three** (registrant password; lock as secret) |

You do **not** need to duplicate email, event name, or event id in the groups — the pipeline supplies:

- `PAYMENT_UI_REGISTRATION_EMAIL` = `jnenglett@yopmail.com`
- `PAYMENT_UI_PARTICIPANT_MATCH` = `jnenglett@yopmail.com`
- `PAYMENT_UI_FINANCE_ORG_NAME` = `ServiceBus Organization`
- `PRECREATED_EVENT_KEY` = `policy_pipeline_2026_27`
- `PRECREATED_EVENT_NAME` = `2026-2027 Policy Pipeline`
- `PRECREATED_EVENT_ID` = `e5c6a717-6e94-4433-055e-08dee1d99de5`
- `LOGIN_USERNAME` / `LOGIN_PASSWORD` (**required** when `PAYMENT_UI_CREATE_EVENT=1` — same MOL group credentials; used for admin create + Pay my Invoices)
- Optional: `PAYMENT_UI_ADMIN_PREP=0` to skip all admin setup
- Optional: `PAYMENT_UI_CREATE_EVENT=0` to use catalog `PRECREATED_EVENT_*` only (no new event)
- Optional: `PAYMENT_UI_EVENT_VISIBILITY_LABEL` = `Everyone` (not `Everyone at AASB`), `PAYMENT_UI_ROLE_NAME` = `Board Secretary`

## Local runs

Copy the matching file: `env/qa.env.example` → `env/qa.env` (same fields as support).

## Pipeline

**SUITE** = `payment-ui`, **ENV** = `qa` | `hotfix` | `support`.

If **Check Payment UI variable group** fails, add `PAYMENT_UI_REGISTRATION_PASSWORD` to **Engagifii-MOL-QA** (or the group for the selected ENV).