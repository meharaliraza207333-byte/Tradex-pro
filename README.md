# TradeX Pro

TradeX Pro is a dark, exchange-style Next.js frontend with an Express/TypeScript identity API. Market data, balances, investments, and trading controls remain clearly labeled demo data; the API does not process financial activity.

## Requirements

- Node.js 20.19+ and npm
- PostgreSQL 14+

## Local setup

1. Install frontend packages:

   ```powershell
   npm install
   ```

2. Create the backend environment file:

   ```powershell
   Copy-Item server\.env.example server\.env
   ```

   Set `DATABASE_URL` to a PostgreSQL database you control. For Supabase, `DATABASE_URL` is the transaction pooler (port 6543, with `pgbouncer=true`) and `DIRECT_URL` is the session pooler (port 5432). Prisma 7.10 reads `DIRECT_URL` from `server/prisma.config.ts` for migrations and the API connects with `DATABASE_URL`. Locally, both can point at the same database. Replace `ACCESS_TOKEN_SECRET`, `REFRESH_TOKEN_SECRET`, and `CSRF_SECRET` with independent random values of at least 32 characters. The development email adapter logs one-time verification and reset links to the API terminal; it does not send email.

3. Add the backend URL to the existing root `.env.local` without replacing other local settings:

   ```text
   API_INTERNAL_URL=http://localhost:4000
   ```

   If the frontend uses a non-default port, add its origin to `WEB_ORIGINS` in `server\.env`. In production, set `TRUST_PROXY` to the actual trusted reverse-proxy address/CIDR; do not trust arbitrary forwarded client IP headers.

4. Generate the Prisma client. The Express application's active schema is managed by the ordered Prisma migrations in `server/prisma/migrations/`. Review and validate migrations before applying them:

   ```powershell
   npm run db:generate
   npm run db:migrate
   ```

   Production, only after verifying the database host/project, migration status, backup, and a test-database rehearsal:

   ```powershell
   npm --prefix server run db:deploy
   ```

   `supabase/migrations/` contains a separate legacy Supabase Auth schema based on `auth.users` and `public.profiles`. The active Express API instead uses Prisma tables such as `tradex_users`. Do not apply the legacy Supabase migration to the application's database as a substitute for Prisma migrations or run both migration systems blindly. Reconcile them only as part of an explicit identity/database migration plan.

   To inspect a real configured database, first configure `DATABASE_URL` and `DIRECT_URL` in the untracked `server/.env` using connection strings for the confirmed Supabase project. Never use the publishable API key as a PostgreSQL credential. Then run `npm --prefix server exec -- prisma validate` and `npm --prefix server exec -- prisma migrate status`. `migrate status` and the health endpoint require an actual reachable database; placeholder URLs are only suitable for schema/client generation and type-checking.

   Wallet/ledger integration tests must use a disposable database explicitly named with `test`, `testing`, or `ci`, never production. Configure `RUN_WALLET_INTEGRATION=true` and `WALLET_TEST_DATABASE_URL` only for that isolated database before running `npm run server:test`. Keep `WALLET_TRANSFERS_ENABLED=false` until those tests pass and the production migration has been reviewed and verified.

   The additive admin RBAC schema is in `server/prisma/migrations/202612160001_admin_rbac/`. Do not deploy it to production until the target database and migration history are verified and the required financial test gate has been reviewed. It creates only the default `USER` assignment for existing/new accounts; it does not grant any admin role. After the migration is intentionally deployed, bootstrap the first Super Admin only from the server environment with `npm --prefix server run admin:bootstrap -- <intended-user-uuid>` and type the displayed full UUID at the confirmation prompt. The command is one-time and writes an audit record. Admin integration tests require a disposable `WALLET_TEST_DATABASE_URL` named `*_test`, `*_testing`, or `*_ci` and `RUN_RBAC_INTEGRATION=true`; they are skipped otherwise. Finance and wallet permissions remain ungranted.

   USDT deposit/withdrawal tables are only an unapplied schema foundation in `server/prisma/migrations/202612160002_usdt_deposits_withdrawals/`; it inserts no network configuration. `DEPOSITS_ENABLED`, `WITHDRAWALS_ENABLED`, `BLOCKCHAIN_MONITORING_ENABLED`, and `WITHDRAWAL_BROADCAST_ENABLED` default to `false`. The current Express route scaffolds remain unavailable even if a flag is changed; there is no provider, network configuration, Finance Admin grant, or tested ledger integration. Do not enable these flags or apply the migration until the intended DB and financial test gates have been verified.

5. Start the API and frontend in separate terminals:

   ```powershell
   npm run server:dev
   ```

   ```powershell
   npm run dev
   ```

The frontend is available at `http://localhost:3000`; the API health endpoint is `http://localhost:4000/api/v1/health`. Health reports separate API, PostgreSQL, Prisma, migration, wallet-schema, and ledger-schema statuses. It returns HTTP 200 only when every check succeeds; otherwise it returns HTTP 503 with safe component-level diagnostics. The Next.js API route proxy forwards browser requests to the Express service so auth cookies remain same-origin and HttpOnly.
In development, the existing clearly marked mock-data screens remain viewable without the API. Production routes fail closed and require an auth cookie when `API_INTERNAL_URL` is missing.

## API

Authentication endpoints include registration, login, logout, refresh, password recovery/reset, email verification, session listing/revocation, and logout from all devices. User endpoints include profile read/update, username availability, referral tree information, and password change. All mutating endpoints require a signed double-submit CSRF token.

The API stores password hashes, one-way hashes of refresh/recovery tokens, and audit/login metadata in PostgreSQL. Profile edits do not allow UID, email, username, phone, referral code, account status, or KYC status to be changed directly. Email and phone verification flows do not claim delivery when no provider is connected. Supabase is used only as PostgreSQL; sign-in stays on this API.

## Production deployment: Vercel + Render

The Next.js frontend stays a normal server-rendered Next.js application on Vercel. Do not enable static export. Its `/api/v1/*` Route Handler forwards requests and auth cookies to the existing Express service, so business logic remains in one backend.

### Vercel frontend

Import the GitHub repository in Vercel and use the repository root as the project root. Vercel detects Next.js automatically; use `npm install` as the install command and `npm run build` as the build command. Do not add an output directory or static export setting.

Set these Project Environment Variables in Vercel (Production, and Preview if desired):

- `API_INTERNAL_URL`: the actual Render backend origin (origin only, no `/api/v1`). Obtain it from the Render service; do not infer it from the service name.
- `NEXT_PUBLIC_SITE_URL`: currently unused by the checked-out frontend/backend code. Email links are generated from Render `WEB_ORIGINS[0]`.

`API_INTERNAL_URL` is server-side only. Do not prefix it with `NEXT_PUBLIC_`. It must be the Render service origin only, with no `/api/v1` path. The Next.js Route Handler appends `/api/v1/<requested-path>` and forwards same-origin `Cookie` and `Authorization` headers plus response `Set-Cookie` values. The frontend `.env.local` is not deployed and must not be committed.

The current Express authentication implementation uses TradeX-issued `tx_access`/`tx_refresh` cookies and verifies TradeX access JWTs against its server-side signing secret, then checks the live session in PostgreSQL. Supabase is used as managed PostgreSQL; this checkout does not use Supabase Auth, Supabase SSR clients, Supabase Storage, or Supabase JWT validation. Do not send Supabase access tokens expecting these endpoints to accept them; changing auth providers requires an intentional backend migration and user identity mapping.

Do not add `SUPABASE_SECRET_KEY` to Vercel for the current architecture; it is not used here. `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` are also unused by this app's current login flow. Configure only `DATABASE_URL` and `DIRECT_URL` on Render for its Supabase PostgreSQL connection.

### Render Express API

Create a Render Blueprint from `render.yaml`, or create a Node Web Service with:

- Root directory: `server`
- Build command: `npm ci --include=dev && npm run build && npm run db:deploy`
- Start command: `npm start`
- Health check path: `/api/v1/health`

Render sets `PORT`; the backend binds to `0.0.0.0`. `db:deploy` applies the existing Prisma migration through `DIRECT_URL`; ensure a database backup and a valid migration connection are available before first production deployment.

Set the following Render environment variables:

- `DATABASE_URL`: Supabase PostgreSQL transaction pooler connection (runtime; usually port 6543 with `pgbouncer=true`).
- `DIRECT_URL`: Supabase PostgreSQL session pooler connection used for migrations (usually port 5432).
- `WEB_ORIGINS`: comma-separated exact browser origins. Include `https://tradex-pro-ebon.vercel.app` and any assigned custom domain.
- `ACCESS_TOKEN_SECRET`, `REFRESH_TOKEN_SECRET`, `CSRF_SECRET`: three separate random secrets, each at least 32 characters.
- `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USER`, `EMAIL_PASSWORD`, `EMAIL_FROM`: production SMTP settings. The API intentionally refuses production startup without SMTP configuration because registration and recovery rely on email delivery.
- `NODE_ENV=production` and `TRUST_PROXY=1`.

The Express CORS allowlist must contain the exact Vercel browser origin. The Vercel proxy forwards the original `Origin` and same-origin cookies to Express. Auth cookies are HttpOnly, Secure in production, and SameSite=Lax.

### Deployment order and checks

1. Configure Render database, SMTP, secrets, and `WEB_ORIGINS`, then deploy the API. Confirm `https://<render-service>/api/v1/health` reports database availability.
2. Set Vercel `API_INTERNAL_URL` to the Render origin and `NEXT_PUBLIC_SITE_URL` to the production origin, then deploy the frontend.
3. In the app, verify registration/email verification, login, refresh, logout, and profile endpoints against the deployed domains. Do not call the integration live until these checks pass.

## Email setup

Development uses a console-only email preview. For production, configure `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USER`, `EMAIL_PASSWORD`, and `EMAIL_FROM`; the API refuses to start in production without SMTP settings. Never commit `.env` files or live credentials.

## Checks

```powershell
npm run lint
npm run build
npm run server:build
npm run server:test
```

Database-backed registration and authentication need a configured PostgreSQL service. The health endpoint reports database readiness; automated unit/API checks that do not need PostgreSQL can run without connecting to a database.
