import type { CookieOptions, Response } from "express";
import { env } from "../config/env.js";

export const ACCESS_COOKIE = "tx_access";
export const REFRESH_COOKIE = "tx_refresh";
export const CSRF_COOKIE = "tx_csrf";

const baseOptions: CookieOptions = {
  httpOnly: true,
  secure: env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/",
};

export function setAuthCookies(response: Response, accessToken: string, refreshToken: string) {
  response.cookie(ACCESS_COOKIE, accessToken, {
    ...baseOptions,
    maxAge: env.ACCESS_TOKEN_TTL_SECONDS * 1000,
  });
  response.cookie(REFRESH_COOKIE, refreshToken, {
    ...baseOptions,
    maxAge: env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
  });
}

export function clearAuthCookies(response: Response) {
  response.clearCookie(ACCESS_COOKIE, baseOptions);
  response.clearCookie(REFRESH_COOKIE, baseOptions);
}

export function setCsrfCookie(response: Response, token: string) {
  response.cookie(CSRF_COOKIE, token, {
    ...baseOptions,
    httpOnly: false,
    maxAge: 8 * 60 * 60 * 1000,
  });
}
