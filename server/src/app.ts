import express from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";
import { readdir } from "node:fs/promises";
import pg from "pg";
import { env } from "./config/env.js";
import { pgConnectionString, prisma } from "./config/prisma.js";
import { AppError } from "./errors/app-error.js";
import { assignRequestId, errorHandler, notFound } from "./middleware/errors.js";
import { authRouter } from "./routes/auth.routes.js";
import { userRouter } from "./routes/user.routes.js";
import { adminRouter } from "./routes/admin.routes.js";
import { walletRouter } from "./routes/wallet.routes.js";
import { depositRouter } from "./routes/deposit.routes.js";
import { withdrawalRouter } from "./routes/withdrawal.routes.js";
import { marketRouter } from "./routes/market.routes.js";
import { tradingRouter } from "./routes/trading.routes.js";
import { asyncHandler } from "./utils/http.js";
import { binanceMarketData } from "./services/binance-market-data.service.js";

type HealthStatus = "HEALTHY" | "DEGRADED" | "FAILED" | "NOT_CONFIGURED" | "NOT_VERIFIED";
type HealthCheck = { status: HealthStatus; message: string };

export const app = express();

app.set("trust proxy", env.TRUST_PROXY);
app.disable("x-powered-by");
app.use(assignRequestId);
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      "default-src": ["'none'"],
      "base-uri": ["'none'"],
      "form-action": ["'none'"],
      "frame-ancestors": ["'none'"],
    },
  },
  referrerPolicy: { policy: "no-referrer" },
  strictTransportSecurity: env.NODE_ENV === "production" ? undefined : false,
}));
app.use((_request, response, next) => {
  response.setHeader("Permissions-Policy", "camera=(), geolocation=(), microphone=()");
  next();
});
app.use(cors({
  credentials: true,
  origin(origin, callback) {
    if (!origin || env.WEB_ORIGINS.includes(origin)) {
      callback(null, true);
      return;
    }
    callback(new AppError(403, "ORIGIN_NOT_ALLOWED", "This origin is not allowed."));
  },
}));
app.use(express.json({ limit: "20kb" }));
app.use(cookieParser());
app.use("/api/v1", rateLimit({
  windowMs: 60 * 1000,
  limit: 120,
  standardHeaders: "draft-8",
  legacyHeaders: false,
}));

app.get("/api/v1/health", asyncHandler(async (_request, response) => {
  const checks: Record<string, HealthCheck> = {
    api: { status: "HEALTHY", message: "Express request handler is responding." },
    postgres: { status: "NOT_VERIFIED", message: "PostgreSQL connectivity has not been checked." },
    prisma: { status: "NOT_VERIFIED", message: "Prisma connectivity has not been checked." },
    migrations: { status: "NOT_VERIFIED", message: "Migration history has not been checked." },
    walletSystem: { status: "NOT_VERIFIED", message: "Wallet schema and initialization have not been checked." },
    ledger: { status: "NOT_VERIFIED", message: "Ledger schema and constraints have not been checked." },
    marketData: { status: "NOT_VERIFIED", message: "Binance public market feed has not been checked." },
  };

  const marketStatus = binanceMarketData.status();
  checks.marketData = marketStatus.status === "LIVE"
    ? { status: "HEALTHY", message: "Binance Spot WebSocket is receiving market updates." }
    : { status: "DEGRADED", message: "Binance Spot WebSocket is unavailable; see /api/v1/markets/health." };

  const postgresClient = new pg.Client({ connectionString: pgConnectionString(env.DATABASE_URL), connectionTimeoutMillis: 5_000 });
  try {
    await postgresClient.connect();
    await postgresClient.query("SELECT 1");
    checks.postgres = { status: "HEALTHY", message: "A direct PostgreSQL SELECT 1 succeeded." };
  } catch (error) {
    const errorType = error instanceof Error ? error.name : "UnknownError";
    console.error(`[${response.locals.requestId}] PostgreSQL health check failed: ${errorType}`);
    checks.postgres = { status: "FAILED", message: "PostgreSQL could not complete a connectivity check. See API logs using the request ID." };
  } finally {
    await postgresClient.end().catch(() => undefined);
  }

  try {
    await prisma.$queryRaw`SELECT 1`;
    checks.prisma = { status: "HEALTHY", message: "Prisma executed a database query successfully." };
  } catch (error) {
    const errorType = error instanceof Error ? error.name : "UnknownError";
    console.error(`[${response.locals.requestId}] Prisma health check failed: ${errorType}`);
    checks.prisma = { status: "FAILED", message: "Prisma could not complete a database query. See API logs using the request ID." };
  }

  if (checks.prisma.status === "HEALTHY") {
    try {
      const migrationRows = await prisma.$queryRaw<Array<{ migrationName: string; finishedAt: Date | null; rolledBackAt: Date | null }>>`
        SELECT migration_name AS "migrationName", finished_at AS "finishedAt", rolled_back_at AS "rolledBackAt"
        FROM public."_prisma_migrations"
      `;
      const applied = new Set(migrationRows.filter((row) => row.finishedAt && !row.rolledBackAt).map((row) => row.migrationName));
      const localMigrations = (await readdir(new URL("../prisma/migrations/", import.meta.url), { withFileTypes: true }))
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name);
      const pending = localMigrations.filter((name) => !applied.has(name));
      const failed = migrationRows.some((row) => !row.finishedAt && !row.rolledBackAt);
      checks.migrations = failed
        ? { status: "FAILED", message: "A Prisma migration is recorded as failed or incomplete." }
        : pending.length
          ? { status: "DEGRADED", message: `Required Prisma migrations are not recorded as applied (${pending.length} pending).` }
          : { status: "HEALTHY", message: "All application Prisma migrations are recorded as applied." };
    } catch (error) {
      const errorType = error instanceof Error ? error.name : "UnknownError";
      console.error(`[${response.locals.requestId}] Migration health check failed: ${errorType}`);
      checks.migrations = { status: "NOT_CONFIGURED", message: "Prisma migration history is not available in this database." };
    }

    try {
      const catalog = await prisma.$queryRaw<Array<{
        walletTables: number;
        ledgerTables: number;
        walletForeignKeys: number;
        ledgerForeignKeys: number;
        walletIndexes: number;
        ledgerIndexes: number;
        walletRlsTables: number;
        walletInitTrigger: boolean;
        immutableEntryTrigger: boolean;
        immutableTransactionTrigger: boolean;
        balanceConstraintTrigger: boolean;
      }>>`
        SELECT
          (SELECT count(*)::int FROM (VALUES ('wallet_accounts'),('wallet_balances')) AS required(name)
            WHERE to_regclass('public.' || required.name) IS NOT NULL) AS "walletTables",
          (SELECT count(*)::int FROM (VALUES ('ledger_accounts'),('ledger_transactions'),('ledger_entries')) AS required(name)
            WHERE to_regclass('public.' || required.name) IS NOT NULL) AS "ledgerTables",
          (SELECT count(*)::int FROM pg_constraint con JOIN pg_class c ON c.oid=con.conrelid JOIN pg_namespace n ON n.oid=c.relnamespace
            WHERE n.nspname='public' AND con.contype='f' AND c.relname IN ('wallet_accounts','wallet_balances')) AS "walletForeignKeys",
          (SELECT count(*)::int FROM pg_constraint con JOIN pg_class c ON c.oid=con.conrelid JOIN pg_namespace n ON n.oid=c.relnamespace
            WHERE n.nspname='public' AND con.contype='f' AND c.relname IN ('ledger_accounts','ledger_transactions','ledger_entries')) AS "ledgerForeignKeys",
          (SELECT count(*)::int FROM pg_index i JOIN pg_class c ON c.oid=i.indrelid JOIN pg_namespace n ON n.oid=c.relnamespace
            WHERE n.nspname='public' AND i.indisvalid AND c.relname IN ('wallet_accounts','wallet_balances')) AS "walletIndexes",
          (SELECT count(*)::int FROM pg_index i JOIN pg_class c ON c.oid=i.indrelid JOIN pg_namespace n ON n.oid=c.relnamespace
            WHERE n.nspname='public' AND i.indisvalid AND c.relname IN ('ledger_accounts','ledger_transactions','ledger_entries')) AS "ledgerIndexes",
          (SELECT count(*)::int FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
            WHERE n.nspname='public' AND c.relname IN ('wallet_accounts','wallet_balances','ledger_accounts','ledger_transactions','ledger_entries') AND c.relrowsecurity) AS "walletRlsTables",
          EXISTS (SELECT 1 FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace
            WHERE n.nspname='public' AND t.tgname='tradex_user_initialize_wallets' AND NOT t.tgisinternal) AS "walletInitTrigger",
          EXISTS (SELECT 1 FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace
            WHERE n.nspname='public' AND t.tgname='ledger_entries_immutable' AND NOT t.tgisinternal) AS "immutableEntryTrigger",
          EXISTS (SELECT 1 FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace
            WHERE n.nspname='public' AND t.tgname='ledger_transactions_immutable' AND NOT t.tgisinternal) AS "immutableTransactionTrigger",
          EXISTS (SELECT 1 FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace
            WHERE n.nspname='public' AND t.tgname='ledger_transactions_balanced' AND NOT t.tgisinternal) AS "balanceConstraintTrigger"
      `;
      const result = catalog[0];
      const walletsReady = result.walletTables === 2 && result.walletForeignKeys >= 2 && result.walletIndexes >= 3 && result.walletRlsTables === 5 && result.walletInitTrigger;
      const ledgerReady = result.ledgerTables === 3 && result.ledgerForeignKeys >= 4 && result.ledgerIndexes >= 5 && result.walletRlsTables === 5 && result.immutableEntryTrigger && result.immutableTransactionTrigger && result.balanceConstraintTrigger;
      checks.walletSystem = walletsReady
        ? { status: "HEALTHY", message: "Wallet tables, foreign keys, indexes, RLS, and automatic user initialization trigger are present." }
        : { status: "DEGRADED", message: "One or more required wallet tables, foreign keys, indexes, RLS settings, or initialization triggers are missing." };
      checks.ledger = ledgerReady
        ? { status: "HEALTHY", message: "Ledger tables, foreign keys, indexes, RLS, immutable-entry/transaction triggers, and balanced-posting constraint trigger are present." }
        : { status: "DEGRADED", message: "One or more required ledger tables, foreign keys, indexes, RLS settings, or integrity triggers are missing." };
    } catch (error) {
      const errorType = error instanceof Error ? error.name : "UnknownError";
      console.error(`[${response.locals.requestId}] Wallet schema health check failed: ${errorType}`);
      checks.walletSystem = { status: "NOT_VERIFIED", message: "Wallet schema could not be inspected." };
      checks.ledger = { status: "NOT_VERIFIED", message: "Ledger schema could not be inspected." };
    }
  }

  const allHealthy = Object.values(checks).every((check) => check.status === "HEALTHY");
  const status = allHealthy ? "HEALTHY" : "DEGRADED";
  const payload = {
    success: allHealthy,
    message: allHealthy ? "Backend and database checks passed." : "One or more backend or database checks need attention.",
    data: { status, service: "tradex-pro-api", checks, timestamp: new Date().toISOString() },
    requestId: response.locals.requestId,
  };
  response.status(allHealthy ? 200 : 503).json(payload);
}));

app.use("/api/v1/auth", authRouter);
app.use("/api/v1/users", userRouter);
app.use("/api/v1/admin", adminRouter);
app.use("/api/v1/wallets", walletRouter);
app.use("/api/v1/deposits", depositRouter);
app.use("/api/v1/withdrawals", withdrawalRouter);
app.use("/api/v1/markets", marketRouter);
app.use("/api/v1/trading", tradingRouter);
app.use(notFound);
app.use(errorHandler);
