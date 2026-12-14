import assert from "node:assert/strict";
import { test } from "node:test";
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

test("protected profile API rejects requests without an access cookie", async () => {
  const response = await request(app).get("/api/v1/users/me");
  assert.equal(response.status, 401);
  assert.equal(response.body.code, "UNAUTHORIZED");
});
