# Authenticated E2E setup

Authenticated Playwright tests never hardcode credentials. They skip when the required variables are unset.

## Required variables

- `E2E_TEST_EMAIL`
- `E2E_TEST_PASSWORD`

`PLAYWRIGHT_TEST_EMAIL` and `PLAYWRIGHT_TEST_PASSWORD` are accepted as aliases.

## Staging account permissions

Use a dedicated staging account, not a production owner account. The account needs:

- a confirmed email and password login
- membership in one staging organization
- read access to dashboard, companies, employees, and notifications
- no permission to delete production data

Do not point these tests at the live production database.

## Run

```bash
cp .env.e2e.example .env.e2e.local
# fill the staging values locally, do not commit them
set -a
source .env.e2e.local
set +a
npm run build
npm run test:e2e
```

Without those variables, `tests/e2e/authenticated-flows.spec.ts` is skipped and the public fault-tolerance suite still runs.
