# Ledger Validation Report

## Execution status

**Actual PostgreSQL ledger validation: NOT RUN.** No `server/.env`, `DATABASE_URL`, `DIRECT_URL`, or isolated `WALLET_TEST_DATABASE_URL` is configured. Prisma did not connect to a database. The local health request did not reach Express because `API_INTERNAL_URL` is absent.

## Source review

Local Prisma migrations and service code define a double-entry wallet ledger using PostgreSQL `NUMERIC(38,18)` and Prisma Decimal. The source includes transaction references, idempotency keys, two-sided entry creation, serializable transaction isolation with retries, immutable entry/transaction triggers, and a deferred balance-by-asset constraint trigger. These facts describe local source, not the remote database.

The migrations contain `DROP CONSTRAINT IF EXISTS` statements in the additive wallet posting migration. They do not drop tables, but must be reviewed against actual remote schema/history before application. No migration was applied in this task.

## Validation matrix

| Case | Expected | Actual | Result |
| --- | --- | --- | --- |
| Required ledger tables | All five wallet/ledger tables present | No DB connection | NOT RUN |
| Foreign keys, indexes, checks, RLS, triggers | Match reviewed migration | Source definitions found; remote catalog unavailable | NOT RUN remotely |
| Debit equals credit per asset | Every posted journal balances | Existing test assertion not executed | NOT RUN |
| Exact decimal amount | No floating point rounding | Decimal code exists; runtime behavior untested | NOT RUN |
| Invalid/zero/negative amount | Rejected without posting | Unit validation assertions were not run in latest invocation | NOT RUN |
| Posted entry mutation/deletion | Rejected by DB trigger | SQL trigger exists locally; DB behavior untested | NOT RUN |
| Posted transaction immutability | Only permitted state transitions | SQL trigger exists locally; DB behavior untested | NOT RUN |
| Unique references/idempotency | Duplicate key rejected, no duplicate posting | Source constraints/service checks exist; DB test not run | NOT RUN |
| Atomicity under error | No partial journal/projection changes | Not executed | NOT RUN |

## Errors and fix/retest

- `npx prisma validate` passed only with a temporary placeholder URL to load config; it was schema validation, not database validation.
- `npx prisma migrate status` is blocked by missing `DATABASE_URL`/`DIRECT_URL`.
- `npm run server:test` did not start because Node 26.13.1/tsx failed with `uv_os_get_passwd returned ENOMEM`.
- No fixes to ledger SQL were made without an isolated PostgreSQL database. No retest occurred.

## Conclusion

Ledger correctness, constraints, balances, and transaction behavior are **not proven**. `WALLET_TRANSFERS_ENABLED` must remain `false`.
