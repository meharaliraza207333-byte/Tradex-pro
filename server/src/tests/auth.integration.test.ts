import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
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

const integrationEnabled = process.env.RUN_DB_INTEGRATION === "true";
const [{ app }, { prisma }, { default: request }] = await Promise.all([
  import("../app.js"),
  import("../config/prisma.js"),
  import("supertest"),
]);

async function deleteTestUser(email: string) {
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (!user) return;
  await prisma.walletBalance.deleteMany({ where: { walletAccount: { userId: user.id } } });
  await prisma.ledgerAccount.deleteMany({ where: { userId: user.id } });
  await prisma.walletAccount.deleteMany({ where: { userId: user.id } });
  await prisma.user.delete({ where: { id: user.id } });
}

test("PostgreSQL identity and session lifecycle", { skip: !integrationEnabled }, async () => {
  const suffix = randomUUID().replaceAll("-", "").slice(0, 10);
  const primaryEmail = `integration-${suffix}@example.test`;
  const referredEmail = `referred-${suffix}@example.test`;
  const primaryUsername = `it_${suffix}`;
  const referredUsername = `ref_${suffix}`;
  const phoneDigits = (BigInt(`0x${suffix}`) % 1_000_000_000n).toString().padStart(9, "0");
  const primaryPhone = `+1415${phoneDigits.slice(0, 7)}`;
  const referredPhone = `+4420${phoneDigits.slice(0, 7)}`;
  const password = "Integration-password-42";
  const primaryAgent = request.agent(app);
  const referredAgent = request.agent(app);
  const previews: string[] = [];
  const originalInfo = console.info;
  console.info = (...args) => { previews.push(args.map(String).join(" ")); };

  async function csrf(agent: typeof primaryAgent) {
    const response = await agent.get("/api/v1/auth/csrf");
    assert.equal(response.status, 200);
    return response.body.data.csrfToken as string;
  }

  async function post(agent: typeof primaryAgent, path: string, body: Record<string, unknown>) {
    const token = await csrf(agent);
    return agent.post(path).set("x-csrf-token", token).send(body);
  }

  function setCookieHeaders(response: { headers: Record<string, unknown> }) {
    const value = response.headers["set-cookie"];
    if (Array.isArray(value)) return value.filter((cookie): cookie is string => typeof cookie === "string");
    return typeof value === "string" ? [value] : [];
  }

  function tokenFromPreview(path: string) {
    const preview = previews.find((line) => line.includes(path));
    assert.ok(preview, `Missing development ${path} preview.`);
    const match = preview.match(/[?&]token=([A-Za-z0-9_-]+)/);
    assert.ok(match, `Missing token in development ${path} preview.`);
    return match[1];
  }

  try {
    const registration = {
      fullName: "Integration User",
      username: primaryUsername,
      email: primaryEmail,
      mobileNumber: primaryPhone,
      password,
      confirmPassword: password,
      country: "Canada",
      referralCode: "",
      termsAccepted: true,
    };

    const created = await post(primaryAgent, "/api/v1/auth/register", registration);
    assert.equal(created.status, 201);
    assert.match(created.body.data.user.uid, /^TX[A-F0-9]{12}$/);
    const primaryId = created.body.data.user.id as string;
    const persisted = await prisma.user.findUnique({ where: { id: primaryId } });
    assert.ok(persisted);
    assert.notEqual(persisted.passwordHash, password);
    assert.ok(persisted.termsAcceptedAt);

    const duplicateEmail = await post(primaryAgent, "/api/v1/auth/register", {
      ...registration,
      username: `du_${suffix}`,
      mobileNumber: `+331${suffix.slice(0, 8)}`,
    });
    assert.equal(duplicateEmail.status, 409);
    assert.equal(duplicateEmail.body.code, "ACCOUNT_EXISTS");
    assert.equal(duplicateEmail.body.details, undefined);

    const verification = await post(primaryAgent, "/api/v1/auth/verify-email", {
      token: tokenFromPreview("/auth/callback?"),
    });
    assert.equal(verification.status, 200);

    const invalidLogin = await post(primaryAgent, "/api/v1/auth/login", {
      identifier: primaryEmail,
      password: "incorrect-password",
    });
    assert.equal(invalidLogin.status, 401);

    const login = await post(primaryAgent, "/api/v1/auth/login", { identifier: primaryUsername, password });
    assert.equal(login.status, 200);
    const loginCookies = setCookieHeaders(login);
    assert.ok(loginCookies.some((cookie) => cookie.startsWith("tx_access=") && cookie.includes("HttpOnly")));
    assert.ok(loginCookies.some((cookie) => cookie.startsWith("tx_refresh=") && cookie.includes("HttpOnly")));

    const profile = await primaryAgent.get("/api/v1/users/me");
    assert.equal(profile.status, 200);
    assert.equal(profile.body.data.uid, created.body.data.user.uid);
    const patchToken = await csrf(primaryAgent);
    const patchedProfile = await primaryAgent.patch("/api/v1/users/me")
      .set("x-csrf-token", patchToken)
      .send({ fullName: "Updated Integration User", country: "United States" });
    assert.equal(patchedProfile.status, 200);

    const invalidReferral = await post(referredAgent, "/api/v1/auth/register", {
      ...registration,
      username: referredUsername,
      email: referredEmail,
      mobileNumber: referredPhone,
      referralCode: "NOT-A-REAL-CODE",
    });
    assert.equal(invalidReferral.status, 422);

    const referredRegistration = await post(referredAgent, "/api/v1/auth/register", {
      ...registration,
      username: referredUsername,
      email: referredEmail,
      mobileNumber: referredPhone,
      referralCode: created.body.data.referralCode,
    });
    assert.equal(referredRegistration.status, 201);
    const referralInfo = await primaryAgent.get("/api/v1/users/referral-info");
    assert.equal(referralInfo.status, 200);
    assert.equal(referralInfo.body.data.counts[0].count, 1);
    assert.notEqual(referredRegistration.body.data.user.uid, created.body.data.user.uid);

    const previousRefreshCookie = loginCookies.find((cookie) => cookie.startsWith("tx_refresh="));
    assert.ok(previousRefreshCookie);
    const previousRefreshToken = previousRefreshCookie.split(";")[0].slice("tx_refresh=".length);
    const rotated = await post(primaryAgent, "/api/v1/auth/refresh", {});
    assert.equal(rotated.status, 200);
    const nextRefreshCookie = setCookieHeaders(rotated).find((cookie) => cookie.startsWith("tx_refresh="));
    assert.ok(nextRefreshCookie);
    const nextRefreshToken = nextRefreshCookie.split(";")[0].slice("tx_refresh=".length);
    assert.notEqual(nextRefreshToken, previousRefreshToken);
    const replayToken = await csrf(primaryAgent);
    const replayed = await request(app).post("/api/v1/auth/refresh")
      .set("Cookie", `tx_refresh=${previousRefreshToken}; tx_csrf=${replayToken}`)
      .set("x-csrf-token", replayToken)
      .send({});
    assert.equal(replayed.status, 401);

    const forgotPassword = await post(primaryAgent, "/api/v1/auth/forgot-password", { email: primaryEmail });
    assert.equal(forgotPassword.status, 200);
    const resetToken = tokenFromPreview("/reset-password?");
    await prisma.passwordResetToken.updateMany({
      where: { userId: primaryId, usedAt: null },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    const expiredReset = await post(primaryAgent, "/api/v1/auth/reset-password", {
      token: resetToken,
      password: "New-integration-password-43",
      confirmPassword: "New-integration-password-43",
    });
    assert.equal(expiredReset.status, 400);

    const sessions = await primaryAgent.get("/api/v1/auth/sessions");
    assert.equal(sessions.status, 200);
    assert.ok(sessions.body.data.length > 0);
    const currentSession = sessions.body.data.find((session: { current: boolean }) => session.current);
    assert.ok(currentSession);
    const revokeToken = await csrf(primaryAgent);
    const revoked = await primaryAgent.delete(`/api/v1/auth/sessions/${currentSession.id}`)
      .set("x-csrf-token", revokeToken);
    assert.equal(revoked.status, 200);
    const afterRevoke = await primaryAgent.get("/api/v1/users/me");
    assert.equal(afterRevoke.status, 401);

    const reLogin = await post(primaryAgent, "/api/v1/auth/login", { identifier: primaryEmail, password });
    assert.equal(reLogin.status, 200);
    const signedOut = await post(primaryAgent, "/api/v1/auth/logout", {});
    assert.equal(signedOut.status, 200);
    assert.equal((await primaryAgent.get("/api/v1/users/me")).status, 401);
  } finally {
    console.info = originalInfo;
    await deleteTestUser(referredEmail);
    await deleteTestUser(primaryEmail);
  }
});
