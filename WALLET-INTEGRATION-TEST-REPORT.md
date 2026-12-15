# Wallet Integration Test Report

## Execution status

**Database integration tests: NOT RUN.** Step 4.3 preflight did not pass: `server/.env`, `DATABASE_URL`, `DIRECT_URL`, and `WALLET_TEST_DATABASE_URL` are absent. The root `.env.local` has no `API_INTERNAL_URL`, so the local health request returned 503 at the Next proxy and never reached Express. No database was contacted, no test users were created, and no balances were changed.

The latest `npm run server:test` also failed before tests started: Node 26.13.1/tsx reported `uv_os_get_passwd returned ENOMEM`.

## Preflight

| Case | Expected | Actual | Result |
| --- | --- | --- | --- |
| Git status/branch and pull | Inspect current work and safely sync | Git executable unavailable | BLOCKED; no pull attempted |
| Database URL and target project | Match PostgreSQL endpoint to intended Supabase project | No PostgreSQL URLs; only the Supabase API URL matches project ref `dtsjpcphywmasxhrvkmu` | BLOCKED |
| Prisma migration history | Read actual remote `_prisma_migrations` | Missing DB URL | NOT RUN |
| Wallet/ledger tables and trigger | Inspect remote catalog | No connection | NOT RUN |
| API/DB health | Successful reachable Express health response | Local proxy HTTP 503; `API_INTERNAL_URL` absent | BLOCKED |
| Test runner | Execute guarded integration tests | tsx bootstrap runtime error above | FAILED BEFORE TESTS |

## Wallet and API test matrix

The existing `server/src/tests/wallet.integration.test.ts` contains a guarded integration scenario. Its source includes initial five-wallet/zero-balance assertions, repeated initialization, transfer posting, exact Decimal balancing, idempotency, locking/partial release, concurrency, reversal, reconciliation, immutable entries, wallet ownership, mass-assignment rejection, and invalid-token rejection. These are source-level assertions only; none passed against a database in this run.

| Test | Expected | Actual | Result |
| --- | --- | --- | --- |
| Five wallet types, exactly five rows, unique IDs, zero balances | One of each wallet for a new user; repeat initialization adds none | Not executed | NOT RUN |
| Wallet ownership and status | Authenticated user sees own wallets; inactive wallets reject movements | Not executed | NOT RUN |
| Available/locked projection | Exact decimal balances agree with ledger | Not executed | NOT RUN |
| `GET /api/v1/wallets` and `/summary` | Authenticated wallet summary from DB | Not executed | NOT RUN |
| `GET /api/v1/wallets/:walletType` | Own wallet only | Not executed | NOT RUN |
| `GET /api/v1/wallets/:walletType/transactions` | Own ledger entries only | Not executed | NOT RUN |
| `POST /api/v1/wallets/internal-transfer` | Authenticated, CSRF-checked, policy-checked atomic transfer | Not executed | NOT RUN |
| User A cannot access/transfer User B wallet | Denied by verified application ownership and DB constraints | Not executed against DB | NOT RUN |

## Fixture safety and cleanup

The test URL guard was tightened: the wallet integration suite now requires the database name to contain a delimited `test`, `testing`, or `ci`; localhost alone no longer qualifies. The suite creates immutable ledger history and currently has no safe record-level cleanup. Run it only on a dedicated disposable test database and discard/recreate that database after the run. Do not point it at production or a shared user database.

## Fixes and retest

- Fix applied: stricter test database name guard.
- Retest: `npm run server:build`, `npm run build`, and `npm run lint` passed after the guard change. Integration retest remains blocked until a disposable database and compatible Node test runtime are available.
- No financial test is marked PASS.
