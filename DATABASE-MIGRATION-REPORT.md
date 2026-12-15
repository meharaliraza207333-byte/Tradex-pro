# TradeX Pro — Database and Migration Verification Report

## Result

**Live database connection and migration application are blocked.** No PostgreSQL database URL is configured in the current workspace: `server/.env` is absent, and `DATABASE_URL`, `DIRECT_URL`, and `WALLET_TEST_DATABASE_URL` are absent from the process environment. The only database-like URL values in `server/.env.example` are local placeholders. No password or connection string was printed or used as a connectivity test.

The `NEXT_PUBLIC_SUPABASE_URL` in the existing root `.env.local` resolves to the intended Supabase project ref `dtsjpcphywmasxhrvkmu`, and `supabase/config.jsonc` names that same project. This confirms the configured **API project URL**, not that a PostgreSQL credential is present or that Prisma connects to that project. The required database URL is missing, so the database hostname could not be matched to the project.

## Migration system comparison

| System | Local history | Tables/identity model | Finding |
| --- | --- | --- | --- |
| Prisma | `202612140001_identity`, `202612150001_wallet_ledger`, `202612150002_wallet_ledger_posting` | Express uses `tradex_users`, `tradex_user_profiles`, wallet and ledger tables through Prisma. | **Authoritative for the currently running Express application.** |
| Supabase CLI | `202612140001_initial_identity.sql` | Legacy migration creates `public.profiles` linked to `auth.users` and policies using `auth.uid()`. | **Separate legacy Supabase Auth design. Do not apply as a duplicate or replacement for the active Prisma identity migration.** |

The active server routes use custom TradeX credentials and sessions stored in the Prisma schema. They do not use Supabase Auth. The Supabase migration therefore does not migrate the active Express schema and must not be blindly pushed.

The most recent prior read-only Supabase CLI history check showed the local legacy Supabase migration ID `202612140001` with no remote timestamp. No migration was applied. A fresh history request during this audit could not run because the CLI attempted to write telemetry under the user profile directory, which is outside the workspace write permission. Prisma migration status could not connect because `DATABASE_URL` was missing.

## Static wallet/ledger migration review

Local Prisma migration SQL defines:

- `wallet_accounts`
- `ledger_accounts`
- `ledger_transactions`
- `ledger_entries`
- `wallet_balances`
- `wallet_transfer_rules`

The SQL source includes foreign keys, indexes, amount/ownership constraints, immutable ledger-entry protection, posting/balance constraint triggers, and an `AFTER INSERT` trigger on `tradex_users` that initializes the five zero-balance USDT wallet accounts and ledger accounts. The posting migration is additive to the wallet foundation.

These are **source-file findings only**. Actual table existence, constraints, indexes, foreign keys, triggers, RLS, recorded migrations, and initialized wallets have not been verified in the remote database. No records or balances were queried or created.

The wallet migrations enable RLS and revoke direct access from `PUBLIC`, `anon`, and `authenticated`; Express uses a separate database connection. Effective database-role grants and RLS behavior still require a real remote audit. The active Prisma identity migration does not provide equivalent RLS coverage for its `tradex_*` tables, as documented in `SECURITY-AUDIT.md`.

## Commands and latest results

| Command/check | Result |
| --- | --- |
| `npx prisma validate` | Passed using a temporary placeholder `DATABASE_URL` only to load Prisma config. This does not test connectivity. |
| `npx prisma migrate status` | Blocked before remote history lookup: missing `DATABASE_URL`/`DIRECT_URL`. |
| `npm run server:build` | Passed when run with a temporary local placeholder URL for Prisma generation/type-checking only. No database connection was made. |
| Supabase CLI remote migration list | Historical read-only snapshot showed the legacy Supabase migration pending; fresh retry was blocked by CLI telemetry file permissions. |
| Local `/api/v1/health` through Next proxy | HTTP 503. `API_INTERNAL_URL` is absent from root `.env.local`, so the request did not reach Express; no PostgreSQL/Prisma result was obtained. The Express health handler now separately checks API, PostgreSQL, Prisma, migration history, wallet/ledger tables, indexes, foreign keys, RLS flags, and integrity/initialization triggers, and returns HTTP 200 only if all checks pass. |

No `db push`, `migrate deploy`, `migrate reset`, drop, truncate, or production data change was performed.

## Safe next steps

1. Add the actual runtime and migration PostgreSQL connection URLs to the local, untracked `server/.env` from the exact Supabase project's database settings. Keep credentials private; do not paste them into chat.
2. Confirm the database hostname/project reference from the URL locally before running Prisma commands.
3. Run `npx prisma validate` and `npx prisma migrate status` from `server/` against that connection. Review every pending Prisma migration and confirm backup/recovery before an explicitly approved deploy.
4. Reconcile the Supabase CLI migration history separately; do not apply its legacy auth schema to the active Prisma database without an intentional migration plan.
5. Create/use a disposable PostgreSQL database named with `test`, `testing`, or `ci`; set `RUN_WALLET_INTEGRATION=true` and `WALLET_TEST_DATABASE_URL` there and run the financial integration suite.
6. Only after those gates pass, verify actual tables, constraints, indexes, foreign keys, triggers, RLS/grants, migration history, and wallet initialization.

Git was unavailable in this environment during this audit, so no pull, commit, or push was attempted. Earlier report details about a previous checkout/fetch are historical and are not a current Git status.
