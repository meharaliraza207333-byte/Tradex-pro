import { Router, type Request } from "express";
import { rateLimit } from "express-rate-limit";
import { env } from "../config/env.js";
import { AppError } from "../errors/app-error.js";
import { authenticate } from "../middleware/authenticate.js";
import { requireCsrf } from "../middleware/csrf.js";
import { asyncHandler, success } from "../utils/http.js";
import { parseInput } from "../validators/parse.js";
import { walletHistoryLimitSchema, walletTransferSchema, walletTypeSchema } from "../validators/schemas.js";
import { getWalletBalance, listWalletTransactions, listWallets, postTransaction, type WalletType } from "../services/wallet-posting.service.js";

const router = Router();
const transferLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
});

router.use(authenticate);

function authenticatedUserId(request: Request) {
  if (!request.auth?.userId) throw new AppError(401, "UNAUTHORIZED", "Authentication required.");
  return request.auth.userId;
}

router.get("/", asyncHandler(async (request, response) => {
  success(response, { ...await listWallets(authenticatedUserId(request)), transferEnabled: env.WALLET_TRANSFERS_ENABLED }, "Wallets loaded.");
}));

router.get("/summary", asyncHandler(async (request, response) => {
  success(response, await listWallets(authenticatedUserId(request)), "Wallet summary loaded.");
}));

router.post("/internal-transfer", transferLimiter, requireCsrf, asyncHandler(async (request, response) => {
  if (!env.WALLET_TRANSFERS_ENABLED) {
    throw new AppError(503, "WALLET_TRANSFERS_DISABLED", "Internal wallet transfers are disabled until database integration checks are verified.");
  }
  const input = parseInput(walletTransferSchema, request.body);
  const result = await postTransaction({
    ...input,
    userId: authenticatedUserId(request),
  });
  success(response, result, "Internal wallet transfer posted.", 201);
}));

router.get("/:walletType/transactions", asyncHandler(async (request, response) => {
  const walletType = parseInput(walletTypeSchema, request.params.walletType) as WalletType;
  const limit = parseInput(walletHistoryLimitSchema, request.query.limit);
  const entries = await listWalletTransactions(authenticatedUserId(request), walletType, limit);
  success(response, entries, "Wallet transactions loaded.");
}));

router.get("/:walletType", asyncHandler(async (request, response) => {
  const walletType = parseInput(walletTypeSchema, request.params.walletType) as WalletType;
  success(response, await getWalletBalance(authenticatedUserId(request), walletType), "Wallet loaded.");
}));

export { router as walletRouter };
