import { Router } from "express";
import { AppError } from "../errors/app-error.js";
import { authenticate } from "../middleware/authenticate.js";
import { requireCsrf } from "../middleware/csrf.js";
import { asyncHandler, success } from "../utils/http.js";
import { setAuthCookies } from "../utils/cookies.js";
import { changePassword } from "../services/auth.service.js";
import { getCurrentProfile, getReferralInfo, updateCurrentProfile, usernameAvailable } from "../services/user.service.js";
import { parseInput } from "../validators/parse.js";
import { changePasswordSchema, profilePatchSchema, usernameSchema } from "../validators/schemas.js";

const router = Router();

router.get("/check-username", asyncHandler(async (request, response) => {
  const username = parseInput(usernameSchema, request.query.username);
  success(response, { available: await usernameAvailable(username) }, "Username availability checked.");
}));

router.get("/me", authenticate, asyncHandler(async (request, response) => {
  const auth = request.auth;
  if (!auth) throw new AppError(401, "UNAUTHORIZED", "Authentication required.");
  success(response, await getCurrentProfile(auth.userId), "Profile loaded.");
}));

router.patch("/me", authenticate, requireCsrf, asyncHandler(async (request, response) => {
  const auth = request.auth;
  if (!auth) throw new AppError(401, "UNAUTHORIZED", "Authentication required.");
  const updates = parseInput(profilePatchSchema, request.body);
  success(response, await updateCurrentProfile(auth.userId, updates), "Profile updated.");
}));

router.get("/referral-info", authenticate, asyncHandler(async (request, response) => {
  const auth = request.auth;
  if (!auth) throw new AppError(401, "UNAUTHORIZED", "Authentication required.");
  success(response, await getReferralInfo(auth.userId), "Referral details loaded.");
}));

router.post("/change-password", authenticate, requireCsrf, asyncHandler(async (request, response) => {
  const auth = request.auth;
  if (!auth) throw new AppError(401, "UNAUTHORIZED", "Authentication required.");
  const input = parseInput(changePasswordSchema, request.body);
  const session = await changePassword(
    auth.userId,
    auth.sessionId,
    input.currentPassword,
    input.newPassword,
    request,
  );
  setAuthCookies(response, session.accessToken, session.refreshToken);
  success(response, null, "Password changed. Other active sessions were signed out.");
}));

export { router as userRouter };
