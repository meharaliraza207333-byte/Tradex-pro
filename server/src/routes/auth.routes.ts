import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { AppError } from "../errors/app-error.js";
import { authenticate } from "../middleware/authenticate.js";
import { requireCsrf } from "../middleware/csrf.js";
import { asyncHandler, success } from "../utils/http.js";
import {
  clearAuthCookies,
  REFRESH_COOKIE,
  setAuthCookies,
  setCsrfCookie,
} from "../utils/cookies.js";
import { createCsrfToken } from "../utils/security.js";
import { parseInput } from "../validators/parse.js";
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  tokenSchema,
} from "../validators/schemas.js";
import {
  listSessions,
  login,
  logout,
  logoutAll,
  refresh,
  register,
  requestPasswordReset,
  resetPassword,
  revokeSession,
  verifyEmail,
} from "../services/auth.service.js";

const router = Router();
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
});
const registrationLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
});
const recoveryLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
});

router.get("/csrf", (_request, response) => {
  const token = createCsrfToken();
  setCsrfCookie(response, token);
  success(response, { csrfToken: token }, "Request token created.");
});

router.post("/register", registrationLimiter, requireCsrf, asyncHandler(async (request, response) => {
  const input = parseInput(registerSchema, request.body);
  const result = await register(input);
  const message = result.emailDelivery === "console"
    ? "Account created. No email was sent; use the verification link in the API server's development console."
    : "Account created. Check your email to verify your account.";
  success(response, { user: result.user, referralCode: result.referralCode, emailDelivery: result.emailDelivery }, message, 201);
}));

router.post("/login", loginLimiter, requireCsrf, asyncHandler(async (request, response) => {
  const input = parseInput(loginSchema, request.body);
  const session = await login(input.identifier, input.password, request);
  setAuthCookies(response, session.accessToken, session.refreshToken);
  success(response, { sessionId: session.sessionId }, "Signed in.");
}));

router.post("/logout", requireCsrf, asyncHandler(async (request, response) => {
  await logout(request.cookies[REFRESH_COOKIE]);
  clearAuthCookies(response);
  success(response, null, "Signed out.");
}));

router.post("/refresh", requireCsrf, asyncHandler(async (request, response) => {
  const refreshToken = request.cookies[REFRESH_COOKIE];
  if (!refreshToken) {
    clearAuthCookies(response);
    throw new AppError(401, "SESSION_EXPIRED", "Your session has expired. Sign in again.");
  }
  try {
    const session = await refresh(refreshToken, request);
    setAuthCookies(response, session.accessToken, session.refreshToken);
    success(response, { sessionId: session.sessionId }, "Session refreshed.");
  } catch (error) {
    clearAuthCookies(response);
    throw error;
  }
}));

router.post("/forgot-password", recoveryLimiter, requireCsrf, asyncHandler(async (request, response) => {
  const { email } = parseInput(forgotPasswordSchema, request.body);
  try {
    await requestPasswordReset(email);
  } catch (error) {
    const errorType = error instanceof Error ? error.name : "UnknownError";
    console.error(`[${response.locals.requestId}] Password recovery email delivery failed: ${errorType}`);
  }
  success(response, null, "If an account exists for that address, password reset instructions will be available through the configured email delivery channel.");
}));

router.post("/reset-password", recoveryLimiter, requireCsrf, asyncHandler(async (request, response) => {
  const input = parseInput(resetPasswordSchema, request.body);
  await resetPassword(input.token, input.password);
  clearAuthCookies(response);
  success(response, null, "Password updated. Sign in with your new password.");
}));

router.post("/verify-email", recoveryLimiter, requireCsrf, asyncHandler(async (request, response) => {
  const { token } = parseInput(tokenSchema, request.body);
  await verifyEmail(token);
  success(response, null, "Email address verified.");
}));

router.get("/sessions", authenticate, asyncHandler(async (request, response) => {
  const auth = request.auth;
  if (!auth) throw new AppError(401, "UNAUTHORIZED", "Authentication required.");
  success(response, await listSessions(auth.userId, auth.sessionId), "Sessions loaded.");
}));

router.delete("/sessions/:id", authenticate, requireCsrf, asyncHandler(async (request, response) => {
  const auth = request.auth;
  if (!auth) throw new AppError(401, "UNAUTHORIZED", "Authentication required.");
  const sessionId = request.params.id;
  if (typeof sessionId !== "string") throw new AppError(400, "INVALID_SESSION_ID", "Session ID is invalid.");
  await revokeSession(auth.userId, sessionId);
  if (sessionId === auth.sessionId) clearAuthCookies(response);
  success(response, null, "Session revoked.");
}));

router.post("/logout-all", authenticate, requireCsrf, asyncHandler(async (request, response) => {
  const auth = request.auth;
  if (!auth) throw new AppError(401, "UNAUTHORIZED", "Authentication required.");
  await logoutAll(auth.userId);
  clearAuthCookies(response);
  success(response, null, "All sessions revoked.");
}));

export { router as authRouter };
