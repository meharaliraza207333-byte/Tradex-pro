import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";

const enabled = process.env.RUN_RBAC_INTEGRATION === "true";
if (!enabled) {
  test("database-backed RBAC integration suite requires RUN_RBAC_INTEGRATION=true and a disposable test DB", { skip: true }, () => {});
} else {
  const testUrl = process.env.WALLET_TEST_DATABASE_URL;
  if (!testUrl) throw new Error("RBAC integration tests require WALLET_TEST_DATABASE_URL pointing to a dedicated disposable test DB.");
  const parsed = new URL(testUrl);
  const name = decodeURIComponent(parsed.pathname.slice(1));
  if (!/(?:^|[_-])(test|testing|ci)(?:$|[_-])/i.test(name)) throw new Error("RBAC tests require a database name containing test, testing, or ci.");
  process.env.DATABASE_URL = testUrl;
  process.env.DIRECT_URL = testUrl;
  process.env.NODE_ENV = "test";
  process.env.WEB_ORIGINS = "http://localhost:3000";
  process.env.ACCESS_TOKEN_SECRET = "rbac-test-access-token-secret-at-least-32-chars";
  process.env.REFRESH_TOKEN_SECRET = "rbac-test-refresh-token-secret-at-least-32-chars";
  process.env.CSRF_SECRET = "rbac-test-csrf-secret-at-least-32-characters";
  process.env.EMAIL_HOST = "";
  process.env.EMAIL_USER = "";
  process.env.EMAIL_PASSWORD = "";

  const [{ prisma }, security, { app }, { default: request }, { userHasPermission }] = await Promise.all([
    import("../config/prisma.js"),
    import("../utils/security.js"),
    import("../app.js"),
    import("supertest"),
    import("../services/rbac.service.js"),
  ]);

  test("RBAC assignment, deny-by-default authorization, revocation, bootstrap boundary and audit trail", async () => {
    const suffix = randomUUID().replaceAll("-", "").slice(0, 12).toLowerCase();
    async function makeUser(prefix: string) {
      const uid = `TX${randomUUID().replaceAll("-", "").slice(0, 12).toUpperCase()}`;
      return prisma.user.create({ data: { uid, username: `${prefix}_${suffix}`.slice(0, 24), email: `${prefix}-${suffix}@example.test`, passwordHash: "integration-test-only" }, select: { id: true, uid: true } });
    }
    const admin = await makeUser("admin");
    const target = await makeUser("target");
    const userRole = await prisma.role.findUniqueOrThrow({ where: { name: "USER" }, select: { id: true } });
    const superRole = await prisma.role.findUniqueOrThrow({ where: { name: "SUPER_ADMIN" }, select: { id: true } });
    const defaultAssignments = await prisma.userRoleAssignment.findMany({ where: { userId: target.id, roleId: userRole.id, status: "ACTIVE" } });
    assert.equal(defaultAssignments.length, 1, "database trigger assigns USER on insert");
    await prisma.userRoleAssignment.create({ data: { userId: admin.id, roleId: superRole.id } });
    assert.equal(await userHasPermission(admin.id, "admins.assign_roles"), true);
    assert.equal(await userHasPermission(target.id, "admins.assign_roles"), false);
    assert.equal(await userHasPermission(admin.id, "finance.read_reports"), false, "financial permission remains ungranted");
    assert.equal(await userHasPermission(admin.id, "wallets.read"), false, "wallet permissions remain ungranted");

    const adminSession = await prisma.userSession.create({ data: { userId: admin.id, refreshTokenHash: security.hashRefreshToken(security.createOpaqueToken()), expiresAt: new Date(Date.now() + 60_000) }, select: { id: true } });
    const targetSession = await prisma.userSession.create({ data: { userId: target.id, refreshTokenHash: security.hashRefreshToken(security.createOpaqueToken()), expiresAt: new Date(Date.now() + 60_000) }, select: { id: true } });
    const adminToken = await security.createAccessToken(admin.id, adminSession.id);
    const targetToken = await security.createAccessToken(target.id, targetSession.id);
    const adminCookie = `tx_access=${adminToken}`;
    const targetCookie = `tx_access=${targetToken}`;
    const currentAdmin = await request(app).get("/api/v1/admin/me").set("Cookie", adminCookie);
    assert.equal(currentAdmin.status, 200);
    const deniedUser = await request(app).get("/api/v1/admin/me").set("Cookie", targetCookie);
    assert.equal(deniedUser.status, 403);

    async function csrf() {
      const response = await request(app).get("/api/v1/auth/csrf");
      assert.equal(response.status, 200);
      return response.body.data.csrfToken as string;
    }
    const grantCsrf = await csrf();
    const assignment = await request(app).post(`/api/v1/admin/users/${target.id}/roles`).set("Cookie", `${adminCookie}; tx_csrf=${grantCsrf}`).set("x-csrf-token", grantCsrf)
      .send({ roleName: "SUPPORT_ADMIN", reason: "Test assignment for isolated RBAC checks" });
    assert.equal(assignment.status, 201);
    assert.equal(assignment.body.data.roleName, "SUPPORT_ADMIN");
    const duplicateCsrf = await csrf();
    const duplicate = await request(app).post(`/api/v1/admin/users/${target.id}/roles`).set("Cookie", `${adminCookie}; tx_csrf=${duplicateCsrf}`).set("x-csrf-token", duplicateCsrf)
      .send({ roleName: "SUPPORT_ADMIN", reason: "Duplicate assignment test should be denied" });
    assert.equal(duplicate.status, 409);

    const selfCsrf = await csrf();
    const selfEscalation = await request(app).post(`/api/v1/admin/users/${admin.id}/roles`).set("Cookie", `${adminCookie}; tx_csrf=${selfCsrf}`).set("x-csrf-token", selfCsrf)
      .send({ roleName: "SUPPORT_ADMIN", reason: "Self assignment must be denied" });
    assert.equal(selfEscalation.status, 403);
    const superCsrf = await csrf();
    const superGrant = await request(app).post(`/api/v1/admin/users/${target.id}/roles`).set("Cookie", `${adminCookie}; tx_csrf=${superCsrf}`).set("x-csrf-token", superCsrf)
      .send({ roleName: "SUPER_ADMIN", reason: "Public route cannot grant Super Admin" });
    assert.equal(superGrant.status, 422);

    const targetAdminData = await request(app).get("/api/v1/admin/users").set("Cookie", targetCookie);
    assert.equal(targetAdminData.status, 403, "support role cannot search users");
    const assignmentRow = await prisma.userRoleAssignment.findUniqueOrThrow({ where: { id: assignment.body.data.id }, select: { roleId: true } });
    const revokeCsrf = await csrf();
    const revoke = await request(app).delete(`/api/v1/admin/users/${target.id}/roles/${assignmentRow.roleId}`).set("Cookie", `${adminCookie}; tx_csrf=${revokeCsrf}`).set("x-csrf-token", revokeCsrf).send({ reason: "Revoke isolated support assignment" });
    assert.equal(revoke.status, 200);
    assert.equal(await userHasPermission(target.id, "support.read"), false, "revocation takes effect on next permission lookup");

    const audit = await prisma.adminAuditLog.findMany({ where: { adminUserId: admin.id, targetUserId: target.id }, orderBy: { createdAt: "asc" } });
    assert.deepEqual(audit.map((row) => row.action), ["ROLE_ASSIGNED", "ROLE_REVOKED"]);
    await assert.rejects(prisma.adminAuditLog.update({ where: { id: audit[0]!.id }, data: { reason: "tamper" } }), "audit rows must be immutable");

    const expiredRole = await prisma.role.findUniqueOrThrow({ where: { name: "READ_ONLY_ADMIN" }, select: { id: true } });
    await prisma.userRoleAssignment.create({ data: { userId: target.id, roleId: expiredRole.id, assignedAt: new Date(Date.now() - 120_000), expiresAt: new Date(Date.now() - 60_000) } });
    assert.equal(await userHasPermission(target.id, "admins.read"), false, "expired role assignments do not authorize");
    await prisma.$disconnect();
  });
}
