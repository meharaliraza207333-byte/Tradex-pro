import type { RequestHandler } from "express";
import { AppError } from "../errors/app-error.js";
import { CSRF_COOKIE } from "../utils/cookies.js";
import { isValidCsrfToken } from "../utils/security.js";

export const requireCsrf: RequestHandler = (request, _response, next) => {
  const cookie = request.cookies[CSRF_COOKIE];
  const header = request.get("x-csrf-token");
  if (!cookie || !header || cookie !== header || !isValidCsrfToken(cookie)) {
    next(new AppError(403, "CSRF_INVALID", "Request security token is missing or invalid."));
    return;
  }
  next();
};
