import assert from "node:assert/strict";
import { test } from "node:test";
import { SignJWT } from "jose";
import "dotenv/config";

process.env.NODE_ENV = "test";
process.env.API_PORT = "4000";
process.env.DATABASE_URL ??= "postgresql://tradex:test@localhost:5432/tradex_test?schema=public";
process.env.WEB_ORIGINS = "http://localhost:3000";
process.env.ACCESS_TOKEN_SECRET = "test-access-token-secret-at-least-32-characters";
process.env.REFRESH_TOKEN_SECRET = "test-refresh-token-secret-at-least-32-characters";
process.env.CSRF_SECRET = "test-csrf-secret-at-least-32-characters";
process.env.EMAIL_HOST = "";
process.env.EMAIL_USER = "";
process.env.EMAIL_PASSWORD = "";

const [{ app }, security, schemas, { default: request }] = await Promise.all([
  import("../app.js"),
  import("../utils/security.js"),
  import("../validators/schemas.js"),
  import("supertest"),
]);

test("passwords are hashed and can be verified without retaining plaintext", async () => {
  const hash = await security.hashPassword("Correct-Horse-Battery-42");
  assert.notEqual(hash, "Correct-Horse-Battery-42");
  assert.equal(await security.verifyPassword("Correct-Horse-Battery-42", hash), true);
  assert.equal(await security.verifyPassword("incorrect-password", hash), false);
});

test("CSRF tokens are signed and tampering is rejected", () => {
  const token = security.createCsrfToken();
  assert.equal(security.isValidCsrfToken(token), true);
  assert.equal(security.isValidCsrfToken(`${token.slice(0, -1)}x`), false);
  assert.equal(security.isValidCsrfToken("not-a-token"), false);
});

test("registration validation enforces terms, matching passwords and international phone format", () => {
  const validRegistration = {
    fullName: "Example Trader",
    username: "example_trader",
    email: "trader@example.test",
    mobileNumber: "+14155550123",
    password: "password123",
    confirmPassword: "different",
    country: "Canada",
    referralCode: "",
    termsAccepted: true,
  };
  const mismatch = schemas.registerSchema.safeParse(validRegistration);
  assert.equal(mismatch.success, false);
  if (!mismatch.success) assert.ok(mismatch.error.issues.some((issue) => issue.path[0] === "confirmPassword"));
  const invalidFields = schemas.registerSchema.safeParse({
    ...validRegistration,
    mobileNumber: "555-0100",
    termsAccepted: false,
    confirmPassword: validRegistration.password,
  });
  assert.equal(invalidFields.success, false);
  if (!invalidFields.success) {
    const fields = new Set(invalidFields.error.issues.map((issue) => issue.path[0]));
    assert.ok(fields.has("mobileNumber"));
    assert.ok(fields.has("termsAccepted"));
  }
});

test("API exposes a CSRF cookie and rejects registration requests without it", async () => {
  const response = await request(app).post("/api/v1/auth/register").send({});
  assert.equal(response.status, 403);
  assert.equal(response.body.code, "CSRF_INVALID");
});

test("trading APIs reject unauthenticated requests while public market health remains available", async () => {
  for (const path of [
    "/api/v1/trading/configuration",
    "/api/v1/trading/contracts/active",
  ]) {
    const response = await request(app).get(path);
    assert.equal(response.status, 401, `${path} should require authentication`);
  }
  const health = await request(app).get("/api/v1/markets/health");
  assert.equal(health.status, 503);
  assert.equal(health.body.data.status, "DATA_UNAVAILABLE");
  const invalidSymbol = await request(app).get("/api/v1/markets/NOPE/candles?interval=2m");
  assert.equal(invalidSymbol.status, 400);
  assert.equal(invalidSymbol.body.code, "INVALID_MARKET_SYMBOL");
});

test("API returns field-level validation errors before database access", async () => {
  const csrf = await request(app).get("/api/v1/auth/csrf");
  const token = csrf.body.data.csrfToken as string;
  assert.equal(csrf.status, 200);
  assert.ok(csrf.headers["set-cookie"]);
  const response = await request(app)
    .post("/api/v1/auth/register")
    .set("Cookie", csrf.headers["set-cookie"])
    .set("x-csrf-token", token)
    .send({});
  assert.equal(response.status, 422);
  assert.equal(response.body.code, "VALIDATION_FAILED");
  assert.ok(response.body.details.fullName);
});

test("state-changing requests reject a foreign Origin even with a valid CSRF token", async () => {
  const csrf = await request(app).get("/api/v1/auth/csrf");
  const token = csrf.body.data.csrfToken as string;
  const response = await request(app)
    .post("/api/v1/auth/register")
    .set("Origin", "https://attacker.example")
    .set("Cookie", csrf.headers["set-cookie"])
    .set("x-csrf-token", token)
    .send({});
  assert.equal(response.status, 403);
  assert.equal(response.body.code, "ORIGIN_NOT_ALLOWED");
});

test("state-changing requests accept the configured Origin", async () => {
  const csrf = await request(app).get("/api/v1/auth/csrf");
  const token = csrf.body.data.csrfToken as string;
  const response = await request(app)
    .post("/api/v1/auth/register")
    .set("Origin", "http://localhost:3000")
    .set("Cookie", csrf.headers["set-cookie"])
    .set("x-csrf-token", token)
    .send({});
  assert.equal(response.status, 422);
  assert.equal(response.body.code, "VALIDATION_FAILED");
});

test("protected profile API rejects requests without an access cookie", async () => {
  const response = await request(app).get("/api/v1/users/me");
  assert.equal(response.status, 401);
  assert.equal(response.body.code, "UNAUTHORIZED");
});

test("protected profile API rejects malformed and expired access tokens", async () => {
  const malformed = await request(app)
    .get("/api/v1/users/me")
    .set("Cookie", "tx_access=not-a-jwt");
  assert.equal(malformed.status, 401);

  const key = new TextEncoder().encode(process.env.ACCESS_TOKEN_SECRET);
  const expiredToken = await new SignJWT({ sid: "00000000-0000-4000-8000-000000000000" })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject("00000000-0000-4000-8000-000000000001")
    .setIssuer("tradex-pro-api")
    .setAudience("tradex-pro-web")
    .setExpirationTime("0s")
    .sign(key);
  const expired = await request(app)
    .get("/api/v1/users/me")
    .set("Cookie", `tx_access=${expiredToken}`);
  assert.equal(expired.status, 401);
});

test("API emits baseline browser security headers", async () => {
  const response = await request(app).get("/api/v1/auth/csrf");
  assert.equal(response.headers["x-content-type-options"], "nosniff");
  assert.match(response.headers["content-security-policy"], /default-src 'none'/);
  assert.match(response.headers["content-security-policy"], /frame-ancestors 'none'/);
  assert.equal(response.headers["permissions-policy"], "camera=(), geolocation=(), microphone=()");
});

test("wallet API requires the existing server-verified authentication cookie", async () => {
  const response = await request(app).get("/api/v1/wallets");
  assert.equal(response.status, 401);
  assert.equal(response.body.code, "UNAUTHORIZED");
});

test("deposit and withdrawal APIs require the existing server-verified authentication cookie", async () => {
  const deposit = await request(app).get("/api/v1/deposits/networks");
  const withdrawal = await request(app).get("/api/v1/withdrawals/history");
  assert.equal(deposit.status, 401);
  assert.equal(deposit.body.code, "UNAUTHORIZED");
  assert.equal(withdrawal.status, 401);
  assert.equal(withdrawal.body.code, "UNAUTHORIZED");
});

test("wallet transfer validation rejects float-like, negative, over-precision and mass-assigned input", () => {
  const valid = {
    sourceWalletType: "FUNDING",
    destinationWalletType: "TRADING",
    amount: "0.000000000000000001",
    idempotencyKey: "test-wallet-idempotency-001",
  };
  assert.equal(schemas.walletTransferSchema.safeParse(valid).success, true);
  for (const amount of ["-1", "1e3", "1.0000000000000000001", "Infinity"]) {
    assert.equal(schemas.walletTransferSchema.safeParse({ ...valid, amount }).success, false);
  }
  assert.equal(schemas.walletTransferSchema.safeParse({ ...valid, userId: "another-user" }).success, false);
  assert.equal(schemas.walletTransferSchema.safeParse({ ...valid, destinationWalletType: "FUNDING" }).success, false);
});
