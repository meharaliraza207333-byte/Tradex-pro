# Financial test results

## Step 5 status (latest)

- Deposit/withdrawal schema and disabled route scaffolding compile, but the migration was not applied.
- The DB URL, RBAC migration status, actual Finance Admin assignment, five-wallet initialization, and ledger posting/locking behavior are not verified against the target database.
- `npm run server:test`: **13 passed, 0 failed, 3 skipped**. The new check confirms deposit and withdrawal routes reject unauthenticated requests. PostgreSQL identity, RBAC, and wallet/ledger integration tests were skipped; no financial database behavior was exercised.
- `npx prisma validate`, `npm run server:build`, `npm run build`, and `npm run lint` passed. Prisma generation/build used a temporary localhost placeholder only; it was not used for connectivity.
- All new feature flags default to false. No network rows, addresses, contract addresses, balances, deposits, withdrawals, or transactions were created.
- Git pull/commit/push could not run because Git is unavailable in the environment.

This is not a financial integration test result and does not authorize feature enablement. Earlier Step 4.3/4.4 attempt history follows.

## Latest Step 4.3 verification attempt

- The latest `npm run server:test` attempt could not start. Node 26.13.1 failed in the `tsx` temporary-directory loader with `uv_os_get_passwd returned ENOMEM` before running any tests.
- `server/.env`, `DATABASE_URL`, `DIRECT_URL`, and `WALLET_TEST_DATABASE_URL` are absent in this workspace. No real database connection or financial integration test was run.
- The latest local `GET /api/v1/health` request through the Next.js proxy returned HTTP 503. `API_INTERNAL_URL` is absent from root `.env.local`, so this request did not reach Express and does not establish PostgreSQL/Prisma health.
- `WALLET_TRANSFERS_ENABLED` is now defaulted to `false` in backend configuration. The server rejects internal transfers while disabled; the wallet UI shows the disabled state.
- Local wallet migration SQL statically contains the five wallet tables, wallet-initialization trigger, ledger immutability triggers, and deferred journal-balance triggers. Remote existence and execution are unverified.
- `npx prisma validate` passed with a temporary placeholder `DATABASE_URL` solely to load Prisma configuration; it is a schema check, not a database connection test.
- `npm run server:build`, `npm run build`, and `npm run lint` passed after the health endpoint changes. The server build used a temporary placeholder URL only for Prisma generation/type-checking.
- The health endpoint implementation now returns separate API, direct PostgreSQL, Prisma, migration, wallet-schema, and ledger-schema checks; PostgreSQL catalogs are used for tables, foreign keys, indexes, RLS flags, and relevant triggers. It has not been exercised against the actual database because Express is not configured/reachable here.

The historical results below are retained for reference. They are not the result of the latest test invocation.

## Local automated checks

- Backend test command: `npm run server:test` — **12 passed, 0 failed, 2 skipped**.
- Passed checks include server-verified authentication on wallet routes, strict decimal/amount validation, rejection of negative/scientific/over-precision amounts, rejection of mass-assigned `userId`, plus the existing auth/CSRF tests.
- Skipped tests: existing PostgreSQL identity lifecycle integration and the new wallet/ledger integration suite.
- Prisma validation and client generation: passed. Backend TypeScript build: passed.
- ESLint: passed. Next.js production build: passed.

## Wallet integration suite

`server/src/tests/wallet.integration.test.ts` covers the five-wallet initialization, zero starting balances, repeated initialization, balanced postings, insufficient and negative amounts, duplicate idempotency, locked funds, release, concurrent transfers, reversal, immutability, reconciliation, and authenticated ownership.

It was **not executed** because `WALLET_TEST_DATABASE_URL` is not configured. The test requires `RUN_WALLET_INTEGRATION=true` and a local database or a database name explicitly marked test/testing/ci. Its funding entry is a test-only balanced fixture and must never target production. The test data persists in the disposable test database because posted financial history is immutable.

## Limits

No actual database, migration, RLS, concurrency, or financial posting behavior was verified. A successful build and unit tests do not establish financial correctness. No live deposits, withdrawals, external credits, or blockchain transactions were performed.
