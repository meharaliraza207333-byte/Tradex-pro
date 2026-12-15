import { randomBytes, randomUUID, createHash, createHmac, timingSafeEqual } from "node:crypto";
import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { env } from "../config/env.js";

const encoder = new TextEncoder();
const accessKey = encoder.encode(env.ACCESS_TOKEN_SECRET);
const refreshKey = encoder.encode(env.REFRESH_TOKEN_SECRET);
const csrfKey = encoder.encode(env.CSRF_SECRET);

export function createUid() {
  return `TX${randomBytes(6).toString("hex").toUpperCase()}`;
}

export function createReferralCode() {
  return randomBytes(5).toString("hex").toUpperCase();
}

export function createOpaqueToken() {
  return randomBytes(32).toString("base64url");
}

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function hashRefreshToken(token: string) {
  return createHmac("sha256", refreshKey).update(token).digest("hex");
}

export async function hashPassword(password: string) {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, hash: string) {
  return bcrypt.compare(password, hash);
}

export async function createAccessToken(userId: string, sessionId: string) {
  return new SignJWT({ sid: sessionId })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuer("tradex-pro-api")
    .setAudience("tradex-pro-web")
    .setIssuedAt()
    .setExpirationTime(`${env.ACCESS_TOKEN_TTL_SECONDS}s`)
    .setJti(randomUUID())
    .sign(accessKey);
}

export async function verifyAccessToken(token: string) {
  const { payload } = await jwtVerify(token, accessKey, {
    algorithms: ["HS256"],
    issuer: "tradex-pro-api",
    audience: "tradex-pro-web",
  });
  if (!payload.sub || typeof payload.sid !== "string") {
    throw new Error("Invalid access token claims.");
  }
  return { userId: payload.sub, sessionId: payload.sid };
}

export function createCsrfToken() {
  const nonce = randomBytes(32).toString("base64url");
  const signature = createHmac("sha256", csrfKey).update(nonce).digest("base64url");
  return `${nonce}.${signature}`;
}

export function isValidCsrfToken(token: string) {
  const [nonce, signature, extra] = token.split(".");
  if (!nonce || !signature || extra) return false;
  const expectedSignature = createHmac("sha256", csrfKey).update(nonce).digest("base64url");
  let actual: Buffer;
  try {
    actual = Buffer.from(signature, "base64url");
  } catch {
    return false;
  }
  const expected = Buffer.from(expectedSignature, "base64url");
  // Require canonical base64url too: alternate encodings can decode to the
  // same bytes while changing unused trailing bits.
  return signature === expectedSignature && actual.length === expected.length && timingSafeEqual(actual, expected);
}
