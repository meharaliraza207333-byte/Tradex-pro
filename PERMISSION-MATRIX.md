# TradeX Pro RBAC Permission Matrix

This matrix describes the grants seeded by `server/prisma/migrations/202612160001_admin_rbac/migration.sql`. It is a code review of the migration, not evidence that the migration has been applied to the connected Supabase database.

| Role | Effective seeded permissions |
| --- | --- |
| `SUPER_ADMIN` | All seeded `users.*`, `admins.*`, `kyc.*`, `support.*`, `trading.*`, and `content.*` permissions. Wallet and finance permissions are excluded. |
| `FINANCE_ADMIN` | None pending the separate financial verification gate. |
| `KYC_ADMIN` | `kyc.read`, `kyc.review`, `kyc.approve`, `kyc.reject` |
| `SUPPORT_ADMIN` | `support.read`, `support.reply`, `support.close` |
| `TRADING_ADMIN` | `trading.read`, `trading.configure` |
| `CONTENT_ADMIN` | `content.read`, `content.create`, `content.update`, `content.publish` |
| `READ_ONLY_ADMIN` | `users.read`, `users.search`, `admins.read` |
| `USER` | None |

The permission catalog also includes `wallets.read`, `wallets.view_history`, `wallets.view_ledger`, `wallets.reconcile`, and `finance.read_reports`; the migration grants none of them to any role. The migration does not create admin assignments. A database trigger assigns only `USER` to new users and backfills only `USER` for existing users.

The Step 5 additive migration adds `deposits.read`, `withdrawals.read`, `withdrawals.review`, `network_config.read`, `network_config.manage`, and `withdrawal_settings.manage` catalog entries. It intentionally assigns none of them to any role. The Finance Admin role therefore still cannot read or approve withdrawal requests.

## Enforcement

- Express authenticates the current account, then resolves active, unexpired role assignments and permission grants from PostgreSQL for protected requests.
- Role/permission fields from the client or JWT are not used to authorize admin operations.
- Admin routes require a database permission. Role assignment and revocation require `admins.assign_roles` / `admins.revoke_roles`, a CSRF check, rate limiting, a reason, and an audit record.
- Public admin registration is absent. The Super Admin bootstrap command requires an active target account and operator confirmation of the complete user UUID. The API cannot assign `SUPER_ADMIN`.
- No financial admin API or balance-editing path is enabled in this milestone.
