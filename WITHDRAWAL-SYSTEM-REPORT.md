# TradeX Pro USDT Withdrawal System Report

## Status: disabled scaffolding only

`WITHDRAWALS_ENABLED=false` and `WITHDRAWAL_BROADCAST_ENABLED=false` by default. The authenticated endpoints return HTTP 503; no request can lock funds, enter review, or broadcast. The `/dashboard/withdraw` page disables its inputs and does not calculate a fee or net amount in the browser.

## Added foundation

- Additive Prisma models/migration for withdrawal requests, review records, ledger lock/release references, and immutable withdrawal audit logs.
- Withdrawal history/request/cancel route paths are mounted behind existing TradeX JWT/session authentication and remain disabled.
- RBAC permission catalog keys for deposits, withdrawals, and network configuration are added by the new migration, but **no role receives them**. Finance Admin has no effective grant.
- Admin deposit/withdrawal/network/withdrawal-settings pages remain permission-gated and show unavailable status; no approval/rejection APIs or controls were added.

## Not implemented or verified

No address validation, KYC eligibility check, backend fee/limit calculation, idempotent request creation, ledger fund lock/release, dual approval, custody broadcast, settlement verification, notification, or reconciliation integration exists. The existing wallet lock/release source is not proven against PostgreSQL; do not use it for withdrawals until Step 4.4 passes.

Never enable withdrawal or broadcast flags based on this scaffold alone.

## Validation

Schema validation, backend/frontend builds, lint, and unit/API tests passed (13 passed, 0 failed, 3 database-dependent tests skipped). No withdrawal ledger, concurrency, approval, release, custody, or settlement test was executed.
