# TradeX Pro Admin Security Test Results

Tests in this report are not marked passed unless they actually ran. The current environment has no configured database URL or disposable test database. The test command initially failed during `tsx` startup under Node 26 (`uv_os_get_passwd returned ENOMEM`); it was rerun successfully with an ephemeral compatibility shim that was removed after the run.

| Test | Expected | Result | Evidence / blocker |
| --- | --- | --- | --- |
| `npx prisma validate` | Valid Prisma schema | PASS | Local schema validation passed after RBAC models were added. |
| Express TypeScript build | Clean server compile | PASS | `npm run server:build` passed with a temporary localhost placeholder solely for Prisma client generation; no database connection was attempted. |
| Next.js production build | App routes compile | PASS | `npm run build` passed after narrowing the admin fallback route and removing the build-time Google Fonts fetch. |
| Lint | No lint errors | PASS | `npm run lint` passed with no warnings. |
| Existing server tests | Unit/API tests run | PASS WITH SKIPS | `npm run server:test` passed: 12 passed, 0 failed, 3 skipped. The skipped tests require PostgreSQL-backed identity, RBAC, and wallet integration; no DB connection was attempted. |
| RBAC test suite | Role assignment, permissions, revocation, audit and denial checks | NOT RUN | Requires a dedicated disposable database and `RUN_RBAC_INTEGRATION=true`; no DB credentials are configured. |
| User denied admin access | 403 | NOT RUN | Requires running API with migrated database and isolated test user. |
| Read-only admin mutation denied | 403 | NOT RUN | Requires database-backed test assignment and API integration. |
| Cross-role isolation | KYC/finance/support scopes isolated | NOT RUN | Requires database-backed test roles and migrated schema. |
| Self-escalation denied | Assignment rejected | NOT RUN | Route guards are implemented, but must be exercised against the test database. |
| Expired/revoked role denied | No authorization | NOT RUN | Middleware queries active, unexpired database assignments; runtime test blocked by missing test DB. |
| Audit immutability | Update/delete rejected | NOT RUN | SQL trigger is present in the unapplied migration; cannot validate remotely here. |
| Supabase RLS/grants | Internal role tables protected | NOT VERIFIED | Migration enables RLS and revokes API-role grants; no actual database connection or catalog inspection is available. |
| Super Admin bootstrap | Explicit confirmed UUID, one-time, audited | NOT RUN | Command intentionally not executed; no verified target database or intended user was supplied. |

The migration grants no wallet or finance permissions. No financial operations were introduced or activated. See `ADMIN-RBAC-REPORT.md` for deployment prerequisites.
