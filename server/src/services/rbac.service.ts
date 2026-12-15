import { prisma } from "../config/prisma.js";

export async function getUserAuthorization(userId: string) {
  const assignments = await prisma.userRoleAssignment.findMany({
    where: {
      userId,
      status: "ACTIVE",
      OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
      role: { status: "ACTIVE" },
    },
    select: {
      role: {
        select: {
          name: true,
          permissions: { select: { permission: { select: { permissionKey: true } } } },
        },
      },
    },
  });
  const roles = [...new Set(assignments.map((assignment) => assignment.role.name))].sort();
  const permissions = [...new Set(assignments.flatMap((assignment) =>
    assignment.role.permissions.map((item) => item.permission.permissionKey)))].sort();
  return { roles, permissions };
}

export async function userHasPermission(userId: string, permission: string) {
  const authorization = await getUserAuthorization(userId);
  return authorization.permissions.includes(permission);
}

export async function userHasRole(userId: string, roleName: string) {
  const authorization = await getUserAuthorization(userId);
  return authorization.roles.includes(roleName);
}
