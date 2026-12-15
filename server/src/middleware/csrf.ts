import type { RequestHandler } from "express";
import { AppError } from "../errors/app-error.js";
import { env } from "../config/env.js";
import { CSRF_COOKIE } from "../utils/cookies.js";
import { isValidCsrfToken } from "../utils/security.js";

export const requireCsrf: RequestHandler = (request, _response, next) => {
  const origin = request.get("origin");
  if (origin) {
    let normalizedOrigin: string;
    try {
      normalizedOrigin = new URL(origin).origin;
    } catch {
      next(new AppError(403, "ORIGIN_NOT_ALLOWED", "This origin is not allowed."));
      return;
    }
    if (normalizedOrigin !== origin || !env.WEB_ORIGINS.includes(origin)) {
      next(new AppError(403, "ORIGIN_NOT_ALLOWED", "This origin is not allowed."));
      return;
    }
  }

  const cookie = request.cookies[CSRF_COOKIE];
  const header = request.get("x-csrf-token");
  if (!cookie || !header || cookie !== header || !isValidCsrfToken(cookie)) {
    next(new AppError(403, "CSRF_INVALID", "Request security token is missing or invalid."));
    return;
  }
  next();
};
