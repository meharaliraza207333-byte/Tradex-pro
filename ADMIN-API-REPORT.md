# TradeX Pro Admin API Report

This milestone reuses the existing Express RBAC APIs. It adds no wallet, ledger, KYC decision, deposit, withdrawal, trading, investment, referral, commission, or reporting data API because database authorization and the production schema remain unverified.

| Endpoint | Behavior | Permission / status |
| --- | --- | --- |
| `GET /api/v1/admin/me` | Returns the authenticated user's own active roles and permissions only; rejects users with no active non-`USER` role. | TradeX HS256 authentication and live database assignment lookup. |
| `GET /api/v1/admin/dashboard` | Real user/admin counts and failed-login count from PostgreSQL. | `admins.read`; implemented in Step 4.5, database operation not verified here. |
| `GET /api/v1/admin/users` | Paginated UID search and whitelisted user fields. | `users.search`; no email search, advanced status filter, or verified KYC filter. |
| `GET /api/v1/admin/users/:id` | Account and role assignment details. | `users.view_details`. |
| `GET /api/v1/admin/roles` | Database role definitions and grants. | `admins.read`. |
| `GET /api/v1/admin/permissions` | Permission catalog and role mappings. | `admins.read`. |
| `GET /api/v1/admin/audit-logs` | Paginated role-management audit records. | `admins.read`; existing implementation supports module/action filters. |
| `POST /api/v1/admin/users/:id/roles` | Audited, reasoned assignment of allowed non-Super-Admin roles. | `admins.assign_roles`, CSRF, rate limit, transaction recheck; not DB-tested. |
| `DELETE /api/v1/admin/users/:id/roles/:roleId` | Audited role revocation. | `admins.revoke_roles`, CSRF, rate limit, transaction recheck; not DB-tested. |

The admin layout checks `/me` before mounting page components, and each existing data endpoint separately verifies permissions. Wallet and ledger permission keys exist in the RBAC catalog but no role is granted them. Deposit/withdrawal, KYC review, unified transactions, and financial report APIs are not implemented or verified.

System health currently uses the existing `/api/v1/health` live API/PostgreSQL/Prisma/migration/schema checks. Its database-backed results have not been obtained in this environment.

Step 5 mounts authenticated `GET /api/v1/deposits/networks`, `/address`, `/history`, `/:id`, and withdrawal request/history/detail/cancel paths. They return 503 disabled/not-configured responses and do not read or write financial tables. No admin deposit/withdrawal processing APIs are present. Deposit/withdrawal and network-settings permission catalog keys were added without grants to any role.
