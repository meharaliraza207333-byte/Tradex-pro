# Wallet Concurrency Test Report

## Execution status

**Concurrency integration test: NOT RUN.** No isolated database URL is configured and `npm run server:test` failed during tsx startup (`uv_os_get_passwd returned ENOMEM`). No concurrent database requests were issued.

## Existing test scenario review

`server/src/tests/wallet.integration.test.ts` contains a `Promise.allSettled` scenario that attempts two transfers from one test wallet, each larger than the remaining single-transfer capacity. It expects exactly one request to commit and the other to reject, then checks the available projection. `server/src/services/wallet-posting.service.ts` uses serializable transactions, stable wallet/balance row-lock ordering in the service, and bounded retries for Prisma serialization conflicts.

These are implementation/test-source observations only. No row locks, serialization retries, database constraints, or final balances were observed in an actual run.

| Case | Expected | Actual | Result |
| --- | --- | --- | --- |
| Two competing transfers | At most one succeeds | Not executed | NOT RUN |
| Final available balance | Nonnegative and reduced only by committed movement | Not observed | NOT RUN |
| Ledger duplicates | One posting per idempotency key | Not observed | NOT RUN |
| Atomic journal/projection update | No partial changes on losing request | Not observed | NOT RUN |
| Deadlock/serialization retry | Safe retry or controlled conflict response | Not observed | NOT RUN |

## Fixes and retest

The integration test database guard now requires a database name marked `test`, `testing`, or `ci`, including for localhost. Retest is pending a disposable database and a functioning Node test runner. `WALLET_TRANSFERS_ENABLED` remains false.
