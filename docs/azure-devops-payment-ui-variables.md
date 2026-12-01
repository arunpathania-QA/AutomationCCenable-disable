# Payment UI — Azure DevOps variables (Support / QA / Hotfix)

Registrant, event, and finance org are **the same** on Support, QA, and Hotfix. Those values are defined in **`azure-pipelines.yml`** (not in each variable group).

Only **`BASE_URL`** and **`PAYMENT_UI_REGISTRATION_PASSWORD`** differ per pipeline run / environment.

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
- `PRECREATED_EVENT_KEY` = `membership_2026_27`
- `PRECREATED_EVENT_NAME` = `2026 Annual Convention`
- `PRECREATED_EVENT_ID` = `dde3c0ed-dd7f-4699-8019-a7b8719b21da`

## Local runs

Copy the matching file: `env/qa.env.example` → `env/qa.env` (same fields as support).

## Pipeline

**SUITE** = `payment-ui`, **ENV** = `qa` | `hotfix` | `support`.

If **Check Payment UI variable group** fails, add `PAYMENT_UI_REGISTRATION_PASSWORD` to **Engagifii-MOL-QA** (or the group for the selected ENV).