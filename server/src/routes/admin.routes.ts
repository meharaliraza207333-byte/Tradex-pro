import { Router } from "express";
import type { Request } from "express";
import { rateLimit } from "express-rate-limit";
import { AccountStatus, Prisma } from "../generated/prisma/client.js";
import { z } from "zod";
import { prisma } from "../config/prisma.js";
import { AppError } from "../errors/app-error.js";
import { authenticate } from "../middleware/authenticate.js";
import { requireCsrf } from "../middleware/csrf.js";
import { authenticateUser, requirePermission } from "../middleware/rbac.js";
import { asyncHandler, success } from "../utils/http.js";
import { parseInput } from "../validators/parse.js";
import { adminAuditQuerySchema, adminIdSchema, adminListQuerySchema, adminRoleAssignmentSchema } from "../validators/admin.validator.js";
import { getUserAuthorization } from "../services/rbac.service.js";

const router = Router();
const roleChangeLimiter = rateLimit({ windowMs: 60_000, limit: 10, standardHeaders: "draft-8", legacyHeaders: false });
router.use(authenticate, authenticateUser);

function currentAdminId(request: Request) {
  if (!request.auth?.userId) throw new AppError(401, "UNAUTHORIZED", "Authentication required.");
  return request.auth.userId;
}

async function assertActorPermission(actorId: string, permissionKey: string, tx: Prisma.TransactionClient) {
  const actor = await tx.user.findFirst({ where: { id: actorId, accountStatus: AccountStatus.ACTIVE }, select: { id: true } });
  if (!actor) throw new AppError(401, "UNAUTHORIZED", "Authentication required.");
  const assignment = await tx.userRoleAssignment.findFirst({
    where: {
      userId: actorId,
      status: "ACTIVE",
      OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
      role: { status: "ACTIVE", permissions: { some: { permission: { permissionKey } } } },
    },
    select: { id: true },
  });
  if (!assignment) throw new AppError(403, "FORBIDDEN", "The required administrative permission is no longer active.");
}

router.get("/me", asyncHandler(async (request, response) => {
  const authorization = await getUserAuthorization(currentAdminId(request));
  if (!authorization.roles.some((role) => role !== "USER")) {
    throw new AppError(403, "ADMIN_ACCESS_REQUIRED", "An active administrator role is required.");
  }
  success(response, authorization, "Current administrator permissions loaded.");
}));

router.get("/dashboard", requirePermission("admins.read"), asyncHandler(async (_request, response) => {
  const [totalUsers, activeUsers, suspendedUsers, assignments, recentActions] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { accountStatus: AccountStatus.ACTIVE } }),
    prisma.user.count({ where: { accountStatus: AccountStatus.SUSPENDED } }),
    prisma.userRoleAssignment.findMany({
      where: { status: "ACTIVE", OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }], role: { name: { not: "USER" }, status: "ACTIVE" } },
      select: { role: { select: { name: true } }, userId: true },
    }),
    prisma.adminAuditLog.findMany({ take: 10, orderBy: { createdAt: "desc" }, select: { id: true, action: true, module: true, reason: true, createdAt: true, admin: { select: { uid: true, username: true } }, targetUser: { select: { uid: true, username: true } } } }),
  ]);
  const failedLoginsLast15Minutes = await prisma.loginHistory.count({
    where: { outcome: "FAILURE", occurredAt: { gte: new Date(Date.now() - 15 * 60 * 1000) } },
  });
  const usersByRole = new Map<string, Set<string>>();
  for (const assignment of assignments) {
    const set = usersByRole.get(assignment.role.name) ?? new Set<string>();
    set.add(assignment.userId);
    usersByRole.set(assignment.role.name, set);
  }
  success(response, {
    totalUsers,
    activeUsers,
    suspendedUsers,
    totalAdminAccounts: new Set(assignments.map((item) => item.userId)).size,
    roleDistribution: [...usersByRole].map(([role, users]) => ({ role, users: users.size })),
    recentAdministrativeActions: recentActions,
    securityAlerts: {
      failedLoginsLast15Minutes,
      threshold: 10,
      status: failedLoginsLast15Minutes >= 10 ? "ELEVATED_FAILED_LOGINS" : "NORMAL",
      windowMinutes: 15,
    },
  }, "Authorized administration statistics loaded.");
}));

router.get("/roles", requirePermission("admins.read"), asyncHandler(async (_request, response) => {
  const roles = await prisma.role.findMany({
    orderBy: { name: "asc" },
    select: { id: true, name: true, description: true, status: true, permissions: { select: { permission: { select: { permissionKey: true, description: true, module: true } } }, orderBy: { permission: { permissionKey: "asc" } } } },
  });
  success(response, roles.map((role) => ({ ...role, permissions: role.permissions.map((item) => item.permission) })), "Role definitions loaded.");
}));

router.get("/permissions", requirePermission("admins.read"), asyncHandler(async (_request, response) => {
  const permissions = await prisma.permission.findMany({ orderBy: [{ module: "asc" }, { permissionKey: "asc" }], select: { permissionKey: true, description: true, module: true, roles: { select: { role: { select: { name: true } } } } } });
  success(response, permissions.map((permission) => ({ ...permission, roles: permission.roles.map((item) => item.role.name) })), "Permission matrix loaded.");
}));

router.get("/users", requirePermission("users.search"), asyncHandler(async (request, response) => {
  const query = parseInput(adminListQuerySchema, request.query);
  const where: Prisma.UserWhereInput = query.q ? { uid: { contains: query.q.toUpperCase(), mode: Prisma.QueryMode.insensitive } } : {};
  const [users, total] = await Promise.all([
    prisma.user.findMany({ where, orderBy: { createdAt: "desc" }, skip: (query.page - 1) * query.limit, take: query.limit, select: { id: true, uid: true, username: true, accountStatus: true, createdAt: true, emailVerifiedAt: true, profile: { select: { fullName: true, country: true } } } }),
    prisma.user.count({ where }),
  ]);
  success(response, { users, pagination: { page: query.page, limit: query.limit, total, pages: Math.ceil(total / query.limit) } }, "Users loaded.");
}));

router.get("/users/:id", requirePermission("users.view_details"), asyncHandler(async (request, response) => {
  const id = parseInput(adminIdSchema, request.params.id);
  const user = await prisma.user.findUnique({
    where: { id },
    select: { id: true, uid: true, username: true, email: true, mobileNumber: true, accountStatus: true, createdAt: true, emailVerifiedAt: true, profile: { select: { fullName: true, country: true } }, roleAssignments: { orderBy: { assignedAt: "desc" }, select: { id: true, status: true, assignedAt: true, expiresAt: true, revokedAt: true, role: { select: { id: true, name: true } }, assigner: { select: { uid: true, username: true } }, revoker: { select: { uid: true, username: true } } } } },
  });
  if (!user) throw new AppError(404, "USER_NOT_FOUND", "User not found.");
  success(response, user, "Authorized user details loaded.");
}));

router.get("/audit-logs", requirePermission("admins.read"), asyncHandler(async (request, response) => {
  const query = parseInput(adminAuditQuerySchema, request.query);
  const where: Prisma.AdminAuditLogWhereInput = {
    ...(query.module ? { module: query.module } : {}),
    ...(query.action ? { action: query.action } : {}),
  };
  const [logs, total] = await Promise.all([
    prisma.adminAuditLog.findMany({ where, orderBy: { createdAt: "desc" }, skip: (query.page - 1) * query.limit, take: query.limit, include: { admin: { select: { uid: true, username: true } }, targetUser: { select: { uid: true, username: true } } } }),
    prisma.adminAuditLog.count({ where }),
  ]);
  success(response, { logs, pagination: { page: query.page, limit: query.limit, total, pages: Math.ceil(total / query.limit) } }, "Administrative audit history loaded.");
}));

router.post("/users/:id/roles", roleChangeLimiter, requireCsrf, requirePermission("admins.assign_roles"), asyncHandler(async (request, response) => {
  const targetUserId = parseInput(adminIdSchema, request.params.id);
  const input = parseInput(adminRoleAssignmentSchema, request.body);
  const actorId = currentAdminId(request);
  if (targetUserId === actorId) throw new AppError(403, "SELF_ROLE_ASSIGNMENT_DENIED", "Administrators cannot change their own role assignments.");
  const expiresAt = input.expiresAt ? new Date(input.expiresAt) : null;
  if (expiresAt && expiresAt <= new Date()) throw new AppError(422, "INVALID_ROLE_EXPIRY", "Role expiry must be in the future.");
  const assignment = await prisma.$transaction(async (tx) => {
    await assertActorPermission(actorId, "admins.assign_roles", tx);
    const target = await tx.user.findFirst({ where: { id: targetUserId, accountStatus: AccountStatus.ACTIVE }, select: { id: true } });
    if (!target) throw new AppError(404, "ACTIVE_USER_NOT_FOUND", "An active target user was not found.");
    const role = await tx.role.findFirst({ where: { name: input.roleName, status: "ACTIVE" }, select: { id: true, name: true } });
    if (!role) throw new AppError(404, "ROLE_NOT_FOUND", "The requested active role was not found.");
    const created = await tx.userRoleAssignment.create({ data: { userId: targetUserId, roleId: role.id, assignedBy: actorId, expiresAt }, select: { id: true, roleId: true, assignedAt: true, expiresAt: true, status: true } });
    await tx.adminAuditLog.create({ data: { adminUserId: actorId, targetUserId, action: "ROLE_ASSIGNED", module: "admins", previousValues: Prisma.JsonNull, newValues: { assignmentId: created.id, role: role.name, expiresAt: expiresAt?.toISOString() ?? null }, reason: input.reason, ipAddress: request.ip?.slice(0, 64) ?? null } });
    return { ...created, roleName: role.name };
  });
  success(response, assignment, "Role assigned and audited.", 201);
}));

router.delete("/users/:id/roles/:roleId", roleChangeLimiter, requireCsrf, requirePermission("admins.revoke_roles"), asyncHandler(async (request, response) => {
  const targetUserId = parseInput(adminIdSchema, request.params.id);
  const roleId = parseInput(adminIdSchema, request.params.roleId);
  const { reason } = parseInput(zodReasonSchema, request.body ?? {});
  const actorId = currentAdminId(request);
  if (targetUserId === actorId) throw new AppError(403, "SELF_ROLE_REVOCATION_DENIED", "Administrators cannot change their own role assignments.");
  const revoked = await prisma.$transaction(async (tx) => {
    await assertActorPermission(actorId, "admins.revoke_roles", tx);
    const assignment = await tx.userRoleAssignment.findFirst({ where: { userId: targetUserId, roleId, status: "ACTIVE", role: { name: { notIn: ["USER", "SUPER_ADMIN"] } } }, select: { id: true, role: { select: { name: true } } } });
    if (!assignment) throw new AppError(404, "ROLE_ASSIGNMENT_NOT_FOUND", "Active revocable role assignment not found.");
    const result = await tx.userRoleAssignment.update({ where: { id: assignment.id }, data: { status: "REVOKED", revokedAt: new Date(), revokedBy: actorId }, select: { id: true, roleId: true, status: true, revokedAt: true } });
    await tx.adminAuditLog.create({ data: { adminUserId: actorId, targetUserId, action: "ROLE_REVOKED", module: "admins", previousValues: { assignmentId: assignment.id, role: assignment.role.name }, newValues: { status: "REVOKED" }, reason, ipAddress: request.ip?.slice(0, 64) ?? null } });
    return result;
  });
  success(response, revoked, "Role revoked and audited.");
}));

const zodReasonSchema = z.object({ reason: z.string().trim().min(8).max(500) }).strict();

export { router as adminRouter };
