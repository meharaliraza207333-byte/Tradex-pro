# TradeX Pro Admin Permission Test Results

| Test | Result | Reason |
| --- | --- | --- |
| Route middleware checks an active database-backed role | NOT RUN | No configured PostgreSQL database and the RBAC migration is unapplied. |
| Normal `USER` receives admin access denial | NOT RUN | Requires migrated RBAC tables and an isolated test account. |
| Sidebar hides modules without permission | CODE REVIEWED | Sidebar filters from the live `/api/v1/admin/me` permission response; runtime/browser verification was unavailable. |
| Direct URL without permission does not mount the page component | CODE REVIEWED | `AdminShell` checks the route permission before rendering children. User detail requires `users.view_details`; server APIs still independently authorize each request. |
| Wallet/ledger data blocked without grants | CODE REVIEWED | Migration grants neither wallet nor finance permission; no wallet/ledger admin data API was added. No DB permissions were inspected. |
| Role revocation removes access | NOT RUN | Requires database-backed role assignment and API test; the existing integration test is skipped without a test DB. |
| Database counts match authorized queries | NOT RUN | No real database connection. Existing overview endpoint requires `admins.read`. |
| Sensitive PII is not exposed to unauthorized roles | PARTIAL / NOT VERIFIED | Existing user list uses selected fields and detail API requires `users.view_details`; live authorization and RLS were not tested. |
| CSV export permission and formula-injection handling | NOT IMPLEMENTED | No CSV export endpoint or UI was added. |

Build and unit test results are recorded in `ADMIN-UI-TESTS.md`. The previous server suite's 12 passing tests do not establish RBAC database integration.
