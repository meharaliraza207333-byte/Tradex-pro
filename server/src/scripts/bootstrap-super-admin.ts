import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { AccountStatus } from "../generated/prisma/client.js";
import { prisma } from "../config/prisma.js";

const userId = process.argv[2];
if (!userId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId)) {
  process.stderr.write("Usage: npm run admin:bootstrap -- <intended-user-uuid>\n");
  process.exitCode = 2;
} else {
  const prompt = createInterface({ input: stdin, output: stdout });
  try {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, uid: true, username: true, accountStatus: true } });
    if (!user || user.accountStatus !== AccountStatus.ACTIVE) throw new Error("Target user was not found or is not active.");
    process.stdout.write(`Bootstrap target: ${user.username} · UID ${user.uid} · UUID ${user.id}\n`);
    const confirmation = await prompt.question("Type the full UUID above to confirm the intended account: ");
    if (confirmation.trim() !== user.id) throw new Error("UUID confirmation did not match; no role was assigned.");

    await prisma.$transaction(async (tx) => {
      const activeSuperAdmin = await tx.userRoleAssignment.findFirst({
        where: { status: "ACTIVE", OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }], role: { name: "SUPER_ADMIN", status: "ACTIVE" } },
        select: { id: true },
      });
      if (activeSuperAdmin) throw new Error("A Super Admin is already assigned. Bootstrap is one-time only.");
      const role = await tx.role.findFirst({ where: { name: "SUPER_ADMIN", status: "ACTIVE" }, select: { id: true } });
      if (!role) throw new Error("RBAC migration is not applied or the SUPER_ADMIN role is unavailable.");
      const assignment = await tx.userRoleAssignment.create({ data: { userId: user.id, roleId: role.id, assignedBy: null }, select: { id: true } });
      await tx.adminAuditLog.create({
        data: {
          adminUserId: user.id,
          targetUserId: user.id,
          action: "SUPER_ADMIN_BOOTSTRAPPED",
          module: "admins",
          newValues: { assignmentId: assignment.id, role: "SUPER_ADMIN" },
          reason: "Initial Super Admin bootstrap; operator confirmed the target UUID in the server console.",
        },
      });
    });
    process.stdout.write("Initial Super Admin assignment recorded with an audit event.\n");
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : "Bootstrap failed."}\n`);
    process.exitCode = 1;
  } finally {
    prompt.close();
    await prisma.$disconnect();
  }
}
