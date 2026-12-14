import express from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";
import { env } from "./config/env.js";
import { prisma } from "./config/prisma.js";
import { AppError } from "./errors/app-error.js";
import { assignRequestId, errorHandler, notFound } from "./middleware/errors.js";
import { authRouter } from "./routes/auth.routes.js";
import { userRouter } from "./routes/user.routes.js";
import { asyncHandler, success } from "./utils/http.js";

export const app = express();

app.set("trust proxy", env.TRUST_PROXY);
app.disable("x-powered-by");
app.use(assignRequestId);
app.use(helmet());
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
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch (error) {
    const errorType = error instanceof Error ? error.name : "UnknownError";
    console.error(`[${response.locals.requestId}] Database health check failed: ${errorType}`);
    throw new AppError(503, "DATABASE_UNAVAILABLE", "The database is currently unavailable.");
  }
  success(response, {
    status: "ok",
    service: "tradex-pro-api",
    database: "available",
    timestamp: new Date().toISOString(),
  }, "Backend is healthy.");
}));

app.use("/api/v1/auth", authRouter);
app.use("/api/v1/users", userRouter);
app.use(notFound);
app.use(errorHandler);
