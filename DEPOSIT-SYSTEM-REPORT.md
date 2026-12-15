# TradeX Pro USDT Deposit System Report

## Status: disabled scaffolding only

The deposit flow is not live. `DEPOSITS_ENABLED=false` by default; the Express routes authenticate requests and then return a safe HTTP 503 while the feature/provider is unavailable. The UI at `/dashboard/deposit` reports this state and never shows a generated address or QR.

## Added foundation

- Additive Prisma schema and migration for supported assets/networks, assigned deposit addresses, deposits, blockchain events, and provider references.
- Migration contains no network rows, addresses, token contracts, credentials, or deposit records. TRC20/BEP20 values must be added only after the exact network, contract and provider are verified.
- `GET /api/v1/deposits/networks`, `/address`, `/history`, and `/:id` are mounted behind existing TradeX JWT/session authentication and remain disabled.
- User page: `/dashboard/deposit`; dashboard/sidebar actions now point to it.
- Blockchain provider interface exists, but no TRON/BSC adapter is registered.

## Not implemented or verified

No approved custody account, address derivation, QR generation, RPC/webhook signature validation, event monitoring, confirmation/reorg handling, idempotent deposit verification, or double-entry Funding Wallet credit path exists. No deposits have been credited. The migration has not been applied and the database is not reachable from this environment.

Never enable `DEPOSITS_ENABLED` or `BLOCKCHAIN_MONITORING_ENABLED` based on this scaffold alone.

## Validation

Prisma schema validation, backend/frontend builds, lint, and unit/API tests passed. The test run had 13 passes and 3 skipped database integration tests. No migration dry-run or remote DB check was possible; tests do not establish deposit correctness.
