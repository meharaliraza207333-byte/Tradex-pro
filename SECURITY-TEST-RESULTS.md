# Security test results

## Local checks

| Check | Result | Notes |
|---|---|---|
| Express unit/security tests | **PASS: 10 passed, 0 failed; 1 skipped** | Includes password hashing, CSRF tampering, registration validation, invalid/missing/expired JWT rejection, origin allow/deny, and API header checks. Run with `npm run server:test`. |
| PostgreSQL auth integration test | **SKIPPED** | `RUN_DB_INTEGRATION=true` and an isolated database are required. No live DB credentials were supplied. This suite includes identity/session lifecycle assertions but does not test RLS. |
| Next.js production build | **PASS** | `npm run build`; Next.js 16.5.1. |
| ESLint | **PASS** | `npm run lint`. |
| Express TypeScript/Prisma build | **PASS** | `npm run server:build` with dummy local `DATABASE_URL`/`DIRECT_URL` values used only for Prisma generation. No database connection was made. |
| Root dependency audit | **PASS: 0 known vulnerabilities** | `npm audit` registry report; 440 dependency graph entries reported. |
| Express dependency audit | **PASS: 0 known vulnerabilities** | `npm --prefix server audit`; 298 dependency graph entries reported. |
| Production API and auth | **NOT VERIFIED in this run** | A prior check returned 503 `API_NOT_CONFIGURED`; production was not rechecked and no credentials/tokens were used. |

## Test coverage limits

Not tested: two independent database users, RLS/grants, Supabase Auth login/refresh, session revocation against PostgreSQL, token replay with DB state, production CORS, production cookie behavior, Render health, Vercel proxy against a reachable backend, database migrations, simultaneous wallet transfers, ledger reconciliation, KYC/avatar access, admin authorization, distributed rate limits, or browser CSP compatibility.

The npm audit result reflects the registry advisory data available at audit time; it does not replace a source review, runtime assessment, or continuous monitoring. No penetration test was performed.

## Commands

```powershell
npm run lint
npm run build
npm run server:test
$env:DATABASE_URL='postgresql://local:local@127.0.0.1:5432/tradex'; $env:DIRECT_URL='postgresql://local:local@127.0.0.1:5432/tradex'; npm run server:build
npm audit
npm --prefix server audit
```

The local dummy URLs above are for Prisma client generation/type checking only. Do not use them for deployment.
