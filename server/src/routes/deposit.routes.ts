import { Router } from "express";
import { env } from "../config/env.js";
import { AppError } from "../errors/app-error.js";
import { authenticate } from "../middleware/authenticate.js";
import { asyncHandler } from "../utils/http.js";

const router = Router();
router.use(authenticate);

function depositsUnavailable(): never {
  if (!env.DEPOSITS_ENABLED) throw new AppError(503, "DEPOSITS_DISABLED", "USDT deposits are disabled. No verified network or custody provider is configured.");
  throw new AppError(503, "DEPOSIT_PROVIDER_NOT_CONFIGURED", "The deposit feature flag is on, but no verified provider adapter and network configuration are available.");
}

const unavailable = asyncHandler(async () => depositsUnavailable());
router.get("/networks", unavailable);
router.get("/address", unavailable);
router.get("/history", unavailable);
router.get("/:id", unavailable);

export { router as depositRouter };
