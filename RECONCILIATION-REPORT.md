# Wallet Reconciliation Report

## Execution status

**Database reconciliation: NOT RUN.** The workspace has no configured PostgreSQL URLs, wallet integration tests did not start, and the Express API could not be reached through the Next proxy. No user wallet was inspected and no correction was made.

## Reconciliation implementation reviewed

The local `reconcileWallet(userId, walletType)` service reads ledger entries for the user's wallet liability accounts, aggregates posted/reversed debits and credits separately for `AVAILABLE` and `LOCKED`, and compares the results with the wallet balance projection inside a repeatable-read transaction. The existing wallet integration suite asserts a successful match after postings and a reversal.

The service returns the projection, ledger-derived balances, and a `reconciled` boolean. The code does not automatically invent or post corrective balances.

## Reconciliation matrix

| Case | Expected | Actual | Result |
| --- | --- | --- | --- |
| Available ledger vs projection | Exact decimal equality | No DB run | NOT RUN |
| Locked ledger vs projection | Exact decimal equality | No DB run | NOT RUN |
| Reconciliation after transfer/lock/release | All buckets match | No DB run | NOT RUN |
| Reconciliation after compensating reversal | Original and reversal entries reconcile | No DB run | NOT RUN |
| Detect projection mismatch | Return `reconciled=false` with both values | No mismatch fixture/test executed | NOT RUN |
| Detect unbalanced or missing entries | Report inconsistency without automatic correction | No DB run | NOT RUN |

## Error, fix, and retest

- Blocker: missing `WALLET_TEST_DATABASE_URL` and runtime test-runner failure `uv_os_get_passwd returned ENOMEM`.
- No reconciliation data or production balance was changed.
- Retest is pending a dedicated disposable database with the reviewed Prisma migrations applied.
