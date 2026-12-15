# TradeX Pro security audit

**Assessment scope:** checked the checked-out Next.js 16.5.1 frontend, Express API, Prisma schema and migrations, historical Supabase SQL, proxy, deployment templates and package manifests. This was a source/configuration review plus local automated checks, not a penetration test. No production database migrations or data were changed.

**Findings:** 14 total — 0 critical, 3 high, 7 medium, 2 low, 2 informational.

## Findings

### Critical

None demonstrated in this review. This is not a declaration that the application is secure.

### High

| ID | Finding and impact | Evidence | Status |
|---|---|---|---|
| H-01 | **The active identity system is custom, not Supabase Auth.** The Express API stores bcrypt password hashes in `tradex_users`, signs its own HS256 access JWTs and persists refresh-token hashes. This conflicts with the requested Supabase Auth model, introduces a separate credential/session system, and means Supabase Auth JWT verification and recovery are not in use. | `server/src/services/auth.service.ts`, `server/src/utils/security.ts`, `server/prisma/schema.prisma` | **Open.** Do not treat the legacy Supabase migration as an active auth provider. Migration needs a planned account migration and live Supabase configuration. |
| H-02 | **The active Prisma identity tables have no RLS policy migration.** The historical `supabase/migrations/202612140001_initial_identity.sql` creates different `profiles`-style tables and policies based on `auth.uid()`. The live Express schema uses `tradex_*` tables and custom user IDs, so those policies do not cover it. Data access security currently depends on the secrecy and grants of the backend database connection. | `server/prisma/schema.prisma`, `server/prisma/migrations/202612140001_identity/migration.sql`, `supabase/migrations/202612140001_initial_identity.sql` | **Open.** Need a reviewed least-privilege database-role/RLS design that maps verified app identity. No DB changes made without a live test environment. |
| H-03 | **Database-backed and two-user authorization tests have not run.** The integration suite is explicitly skipped unless `RUN_DB_INTEGRATION=true`; no isolated test database credentials were supplied. It therefore does not establish session revocation, ownership isolation, migration behavior, or RLS boundaries. | `server/src/tests/auth.integration.test.ts` | **Open.** Run on a disposable test database and test at least two independent identities/privilege levels. |

### Medium

| ID | Finding and impact | Evidence | Status |
|---|---|---|---|
| M-01 | **Production backend availability/configuration is not verified.** The frontend proxy requires server-only `API_INTERNAL_URL`; Render must provide the database, three independent auth/CSRF secrets, SMTP, and the Vercel origin. A prior check of the deployed health endpoint returned `API_NOT_CONFIGURED` (503); it was not rechecked in this audit. | `lib/backend-url.ts`, `app/api/v1/[...path]/route.ts`, `render.yaml`; prior deployment check | **Open/configuration-dependent.** Do not claim live authentication works until health, DB, and auth are verified against deployed services. |
| M-02 | **Rate limits use in-memory stores.** Per-process limits can be bypassed across multiple instances/restarts and are not a distributed abuse-control boundary. | `server/src/app.ts`, `server/src/routes/auth.routes.ts` | **Open.** Add a shared store (for example managed Redis) before horizontal scaling. Current route-specific limits and global API limit remain in place. |
| M-03 | **No server-side role/permission model is implemented.** There is no role column/claims source or reusable role middleware. No admin API was found, but future admin endpoints must not rely on UI visibility. | Prisma schema, `server/src/middleware`, `server/src/routes` | **Open/foundation absent.** Add server-managed roles and authorization before introducing privileged routes. |
| M-04 | **Core identity tables have no active RLS coverage; effective external-role grants were not inspectable.** This overlaps H-02 but remains a concrete production configuration check: public/anon/authenticated SQL roles must not gain direct access to the Prisma tables. | Prisma migrations and no database connection in this review | **Open.** Verify grants on the actual Supabase project using a least-privilege SQL audit. |
| M-05 | **Wallet/ledger migration is not database- or concurrency-tested.** It has `NUMERIC` values, a transactional internal-transfer function, locking, idempotency constraints, immutable ledger triggers and deny-by-default RLS for client roles, but the migration is not verified as applied and no financial endpoint exists. | `server/prisma/migrations/202612150001_wallet_ledger/migration.sql` | **Open/test pending.** Do not expose or use the transfer function until migration and negative/concurrent tests pass. |
| M-06 | **KYC/avatar handling is incomplete for the active Prisma system.** There is no active Express upload/download implementation or private-bucket integration. The old Supabase migration creates a private avatar bucket, but it belongs to the inactive Supabase Auth schema. | `server/src/routes`, active migrations, historical Supabase migration | **Open/not implemented.** No KYC file access endpoint was found. |
| M-07 | **Next.js CSP only sets frame protection.** It prevents framing, but does not yet define a complete resource policy; a complete policy needs nonce-aware Next scripts/styles and visual/regression validation. Express API responses have a restrictive `default-src 'none'` CSP. | `next.config.ts`, `server/src/app.ts` | **Partial.** Add a full frontend policy after a browser pass to avoid breaking Next rendering. |

### Low

| ID | Finding and impact | Evidence | Status |
|---|---|---|---|
| L-01 | **Account lockout can be abused to temporarily lock a known account.** Five failures trigger a 15-minute lock; IP limits mitigate but do not eliminate distributed abuse. | `server/src/services/auth.service.ts`, `server/src/routes/auth.routes.ts` | **Mitigated, residual risk.** Consider progressive delay and user notifications after production observability is configured. |
| L-02 | **Historical Supabase and active Prisma schemas coexist and diverge.** This can mislead operators about which schema, policies, and authentication flow are live. | `supabase/migrations/*`, `server/prisma/*` | **Open/documented.** Reconcile schemas as part of the planned auth/database migration. |

### Informational

| ID | Finding | Evidence | Status |
|---|---|---|---|
| I-01 | No active Supabase browser/server client was found in the current login flow; `SUPABASE_SECRET_KEY` and Supabase Auth are not used by the checked-out backend. | source search and README | Documented; do not configure/expose unused secrets as a substitute for integration. |
| I-02 | `SECURITY DEFINER` functions in the historical Supabase migration set an empty `search_path` and schema-qualify references. Those functions are not the active Prisma schema path. | `supabase/migrations/202612140001_initial_identity.sql` | Source-reviewed only; database grants/execution were not tested. |

## What is currently in place

- Express authenticates a signed HS256 JWT with issuer, audience, expiration and session ID, then checks the corresponding unrevoked/unexpired session and active account in PostgreSQL.
- Passwords use bcrypt (cost 12); refresh tokens are opaque and stored as HMAC hashes; refresh rotates tokens and detects reuse.
- Access and refresh cookies are HttpOnly, Secure in production, SameSite=Lax; CSRF uses a signed double-submit cookie/header.
- Zod request schemas, API request IDs, sanitized server errors, Helmet, a 20 KB JSON limit, exact configured CORS origins, and endpoint/API rate limits are present.
- Registration conflict details are now generic and unknown/locked login attempts perform a dummy bcrypt comparison to reduce account enumeration by response timing.
- Cookie-authenticated state-changing requests now reject an unconfigured `Origin` when the header is present, in addition to validating the CSRF token.
- API and frontend response security headers are added; API CSP is restrictive and frontend frame embedding is denied.
- Root and backend npm audit reports returned zero known advisories at audit time.

## Production readiness

**Not production-ready based on this review.** The Supabase Auth/RLS mismatch and lack of database authorization tests are release blockers for the requested architecture. Production API reachability, credentials, database grants, migrations, backups, monitoring, distributed rate limiting, full CSP compatibility, wallet concurrency, and file-storage controls remain unverified or incomplete. No professional penetration test was performed.
