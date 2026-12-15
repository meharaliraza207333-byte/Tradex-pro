import { Router } from "express";
import { env } from "../config/env.js";
import { AppError } from "../errors/app-error.js";
import { authenticate } from "../middleware/authenticate.js";
import { requireCsrf } from "../middleware/csrf.js";
import { asyncHandler } from "../utils/http.js";

const router = Router();
router.use(authenticate);

function withdrawalsUnavailable(): never {
  if (!env.WITHDRAWALS_ENABLED) throw new AppError(503, "WITHDRAWALS_DISABLED", "USDT withdrawals are disabled. No verified custody provider or Finance Admin review workflow is configured.");
  throw new AppError(503, "WITHDRAWAL_PROCESSING_NOT_CONFIGURED", "The withdrawal feature flag is on, but request review, ledger locking, custody, and settlement verification are not implemented.");
}

const unavailable = asyncHandler(async () => withdrawalsUnavailable());
router.post("/", requireCsrf, unavailable);
router.get("/history", unavailable);
router.get("/:id", unavailable);
router.post("/:id/cancel", requireCsrf, unavailable);

export { router as withdrawalRouter };
