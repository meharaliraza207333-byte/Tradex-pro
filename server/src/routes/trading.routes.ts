import { Router } from "express";
import { env } from "../config/env.js";
import { AppError } from "../errors/app-error.js";
import { authenticate } from "../middleware/authenticate.js";
import { requireCsrf } from "../middleware/csrf.js";
import { asyncHandler } from "../utils/http.js";

const router = Router();
router.use(authenticate);

const notReady = asyncHandler(async () => {
  if (!env.TRADING_ENABLED) {
    throw new AppError(503, "TRADING_DISABLED", "Trading is disabled. No contracts can be previewed or placed.");
  }
  throw new AppError(503, "TRADING_NOT_CONFIGURED", "Trading remains unavailable until verified market data, configuration and ledger settlement services are installed and reviewed.");
});

router.get("/configuration", notReady);
router.get("/contracts/active", notReady);
router.get("/contracts/history", notReady);
router.post("/preview", requireCsrf, notReady);
router.post("/contracts", requireCsrf, notReady);
router.get("/contracts/:id", notReady);

export { router as tradingRouter };
