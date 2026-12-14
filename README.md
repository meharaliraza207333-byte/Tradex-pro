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

   Set `DATABASE_URL` to a PostgreSQL database you control. Replace `ACCESS_TOKEN_SECRET` and `CSRF_SECRET` with independent random values of at least 32 characters. The development email adapter logs one-time verification and reset links to the API terminal; it does not send email.

3. Add the backend URL to the existing root `.env.local` without replacing other local settings:

   ```text
   API_INTERNAL_URL=http://localhost:4000
   ```

   If the frontend uses a non-default port, add its origin to `WEB_ORIGINS` in `server\.env`. In production, set `TRUST_PROXY` to the actual trusted reverse-proxy address/CIDR; do not trust arbitrary forwarded client IP headers.

4. Generate the Prisma client and apply the initial migration:

   ```powershell
   npm run db:generate
   npm run db:migrate -- --name identity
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

The API stores password hashes, one-way hashes of refresh/recovery tokens, and audit/login metadata in PostgreSQL. Profile edits do not allow UID, email, username, phone, referral code, account status, or KYC status to be changed directly. Email and phone verification flows do not claim delivery when no provider is connected.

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
