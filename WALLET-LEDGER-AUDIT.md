# Wallet and ledger foundation audit

## Status

**Implementation prepared locally; not verified against a database and not production-ready.** No balances were created in a live database, no migration was applied, and no blockchain/deposit/withdrawal activity was implemented.

## Architecture and files

- Reuses the existing Express API, custom JWT/session middleware, Prisma client, PostgreSQL schema and audit log.
- `server/prisma/schema.prisma` models `wallet_accounts`, `ledger_accounts`, `ledger_transactions`, `ledger_entries`, `wallet_balances`, and `wallet_transfer_rules`.
- `server/prisma/migrations/202612150002_wallet_ledger_posting/migration.sql` is additive to the existing wallet schema. It adds separate AVAILABLE/LOCKED liability subaccounts, creates locked accounts for existing wallets, keeps new-user initialization idempotent, makes internal-transfer account selection explicit, restricts posted transaction transitions, and validates journal balance by asset at commit.
- `server/src/services/wallet-posting.service.ts` owns transfer posting, lock/release, compensating reversal, wallet reads, history, and repeatable-read reconciliation. Uses PostgreSQL `NUMERIC(38,18)` and Prisma Decimal; it does not convert amounts to JavaScript floating-point for accounting.
- `server/src/routes/wallet.routes.ts` exposes authenticated wallet summary/detail/history and internal transfer routes. User identity comes only from the verified request context. State-changing transfers require CSRF and have an additional rate limit.
- `server/src/app.ts` mounts the wallet API. `app/wallets/page.tsx` reads authenticated backend balances and entries. Deposit/withdraw remain disabled, and the UI no longer displays mock balances as account values.

## Controls and scope

- Every user is provisioned with five zero-balance USDT wallets by the migration trigger and existing-user backfill. Unique constraints make initialization idempotent.
- The source and destination must belong to the authenticated user; transfer routes do not accept `userId`.
- Enabled transfer rules are checked from the database; the current migration allows FUNDING to TRADING and FUNDING to INVESTMENT.
- PostgreSQL transactions use serializable isolation, ordered row locks, bounded serialization retries, idempotency keys, ledger entries, balance projection updates and audit records in one transaction.
- Lock/release moves are journaled between separate available and locked liability subaccounts. Reversals post new opposite entries and cannot reduce a projection below zero.
- Posted journal entries cannot be updated or deleted by the trigger; posted transaction identity is immutable, with only posting and compensating-reversal state changes permitted.
- Wallet tables have RLS enabled and deny direct `anon`/`authenticated` access. The Express database role may bypass RLS; Express ownership checks remain mandatory. The actual role grants and project settings were not inspectable here.
- No role-based admin system, external funding credit, deposit/withdrawal endpoint, provider integration, or live money movement is added.

## Remaining verification

The SQL migration has not been run on an isolated PostgreSQL database. The remote Supabase project is not linked/authenticated for migration operations, and actual `DATABASE_URL`/`DIRECT_URL` are absent. Therefore the migration trigger, concurrency behavior, projection reconciliation and database RLS/grants are unverified. Do not deploy or enable financial operations until the database integration suite passes against an isolated test database and the migrations are reviewed against remote history.
