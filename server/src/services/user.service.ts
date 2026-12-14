import { prisma } from "../config/prisma.js";
import { AppError } from "../errors/app-error.js";
import type { ProfilePatchInput } from "../validators/schemas.js";

export async function getCurrentProfile(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { profile: true, referralCode: true },
  });
  if (!user || !user.profile) throw new AppError(404, "PROFILE_NOT_FOUND", "Profile was not found.");
  return {
    id: user.id,
    uid: user.uid,
    username: user.username,
    email: user.email,
    mobileNumber: user.mobileNumber,
    emailVerified: Boolean(user.emailVerifiedAt),
    emailVerifiedAt: user.emailVerifiedAt,
    phoneVerified: Boolean(user.phoneVerifiedAt),
    phoneVerifiedAt: user.phoneVerifiedAt,
    accountStatus: user.accountStatus,
    kycStatus: user.profile.kycStatus,
    fullName: user.profile.fullName,
    country: user.profile.country,
    profilePictureUrl: user.profile.profilePictureUrl,
    referralCode: user.referralCode?.code ?? null,
    registrationDate: user.createdAt,
  };
}

export async function updateCurrentProfile(userId: string, updates: ProfilePatchInput) {
  const profile = await prisma.$transaction(async (transaction) => {
    const updated = await transaction.userProfile.update({
      where: { userId },
      data: updates,
      select: {
        fullName: true,
        country: true,
        profilePictureUrl: true,
        kycStatus: true,
        updatedAt: true,
      },
    });
    await transaction.auditLog.create({
      data: { actorId: userId, subjectUserId: userId, action: "PROFILE_UPDATED", details: updates },
    });
    return updated;
  });
  return profile;
}

export async function usernameAvailable(username: string, currentUserId?: string) {
  const existing = await prisma.user.findUnique({
    where: { username },
    select: { id: true },
  });
  return !existing || existing.id === currentUserId;
}

export async function getReferralInfo(userId: string) {
  const [user, relationships] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { uid: true, referralCode: { select: { code: true } } },
    }),
    prisma.referralRelationship.findMany({
      where: { ancestorUserId: userId, level: { lte: 3 } },
      orderBy: [{ level: "asc" }, { createdAt: "desc" }],
      select: {
        level: true,
        createdAt: true,
        descendant: {
          select: {
            uid: true,
            username: true,
            createdAt: true,
            profile: { select: { fullName: true } },
          },
        },
      },
    }),
  ]);
  if (!user || !user.referralCode) throw new AppError(404, "REFERRAL_NOT_FOUND", "Referral information was not found.");

  const tree = [1, 2, 3].map((level) => ({
    level,
    referrals: relationships
      .filter((relationship) => relationship.level === level)
      .map((relationship) => ({
        uid: relationship.descendant.uid,
        username: relationship.descendant.username,
        fullName: relationship.descendant.profile?.fullName ?? null,
        joinedAt: relationship.descendant.createdAt,
        referredAt: relationship.createdAt,
      })),
  }));
  return {
    uid: user.uid,
    referralCode: user.referralCode.code,
    tree,
    counts: tree.map(({ level, referrals }) => ({ level, count: referrals.length })),
  };
}
