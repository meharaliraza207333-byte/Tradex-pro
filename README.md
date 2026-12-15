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

4. Generate the Prisma client. The initial migration is `server/prisma/migrations/202612140001_identity`. Apply it locally with `migrate dev`, and in production with `migrate deploy`:

   ```powershell
   npm run db:generate
   npm run db:migrate
   ```

   Production:

   ```powershell
   npm --prefix server run db:deploy
   ```

5. Start the API and frontend in separate terminals:

   ```powershell
   npm run server:dev
   ```

   ```powershell
   npm run dev
   ```

The frontend is available at `http://localhost:3000`; the API health endpoint is `http://localhost:4000/api/v1/health`. The Next.js API route proxy forwards browser requests to the Express service so auth cookies remain same-origin and HttpOnly.
In development, the existing clearly marked mock-data screens remain viewable without the API. Production routes fail closed and require an auth cookie when `API_INTERNAL_URL` is missing.

## API

Authentication endpoints include registration, login, logout, refresh, password recovery/reset, email verification, session listing/revocation, and logout from all devices. User endpoints include profile read/update, username availability, referral tree information, and password change. All mutating endpoints require a signed double-submit CSRF token.

The API stores password hashes, one-way hashes of refresh/recovery tokens, and audit/login metadata in PostgreSQL. Profile edits do not allow UID, email, username, phone, referral code, account status, or KYC status to be changed directly. Email and phone verification flows do not claim delivery when no provider is connected. Supabase is used only as PostgreSQL; sign-in stays on this API.

## Production deployment: Vercel + Render

The Next.js frontend stays a normal server-rendered Next.js application on Vercel. Do not enable static export. Its `/api/v1/*` Route Handler forwards requests and auth cookies to the existing Express service, so business logic remains in one backend.

### Vercel frontend

Import the GitHub repository in Vercel and use the repository root as the project root. Vercel detects Next.js automatically; use `npm install` as the install command and `npm run build` as the build command. Do not add an output directory or static export setting.

Set these Project Environment Variables in Vercel (Production, and Preview if desired):

- `API_INTERNAL_URL`: the Render backend origin, e.g. `https://tradex-pro-api.onrender.com` (origin only, no `/api/v1`).
- `NEXT_PUBLIC_SITE_URL`: the canonical Vercel production origin, e.g. `https://tradex-pro.vercel.app`.

`API_INTERNAL_URL` is server-side only. Do not prefix it with `NEXT_PUBLIC_`. The frontend `.env.local` is not deployed and must not be committed.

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
- `WEB_ORIGINS`: comma-separated exact browser origins, including the Vercel production origin and any assigned custom domain, for example `https://tradex-pro.vercel.app`.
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
