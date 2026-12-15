# Security fixes made

## Code changes

- `server/src/middleware/csrf.ts`: validates any supplied request `Origin` against the exact configured `WEB_ORIGINS` list before accepting cookie-authenticated state changes. Missing Origin remains usable for non-browser clients but still requires the signed CSRF cookie/header.
- `server/src/services/auth.service.ts`: removes field-specific duplicate-registration details and adds a dummy bcrypt verification for unknown or locked login attempts to make account enumeration harder.
- `server/src/app.ts`: configures API CSP, `Referrer-Policy`, production-only HSTS, and `Permissions-Policy` while preserving exact CORS behavior.
- `next.config.ts`: adds `nosniff`, referrer and permissions policies, frame-ancestor protection, and production HSTS. No visual components or authentication UI were redesigned.
- `server/src/tests/auth.test.ts`: adds CSRF-origin, malformed/expired JWT and security-header regression cases.
- `server/src/tests/auth.integration.test.ts`: updates duplicate-registration expectations to require a generic response.

## Database and deployment

- No database migration was applied or modified for this audit. The existing wallet ledger migration was reviewed but not executed or proven safe against a live database.
- No `.env.local` or production secret was read into output, overwritten, or committed. No credentials were added to source.
- No Git push or deployment was performed.

## Not fixed in this pass

- The active identity stack remains custom bcrypt/JWT/session auth, not Supabase Auth. A safe transition requires an explicit migration plan and configured/test Supabase project.
- The active `tradex_*` identity tables still need a verified least-privilege/RLS design and two-user DB tests. The old Supabase migration is not a substitute.
- Production Render/Vercel configuration, deployed API reachability, DB grants, SMTP delivery, backups, monitoring, distributed rate limits, admin RBAC, private uploads, and full frontend CSP have not been completed or verified.
- Wallet functionality remains a schema/function foundation only. Do not interpret demo balances or migration SQL as live or tested financial operations.
