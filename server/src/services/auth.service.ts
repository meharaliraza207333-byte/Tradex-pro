import { AccountStatus, LoginOutcome } from "../generated/prisma/client.js";
import type { Request } from "express";
import { env } from "../config/env.js";
import { prisma } from "../config/prisma.js";
import { AppError } from "../errors/app-error.js";
import { sendPasswordResetEmail, sendVerificationEmail } from "./email.js";
import {
  createAccessToken,
  createOpaqueToken,
  createReferralCode,
  createUid,
  hashPassword,
  hashRefreshToken,
  hashToken,
  verifyPassword,
} from "../utils/security.js";
import type { RegistrationInput } from "../validators/schemas.js";

type RequestMetadata = Pick<Request, "ip" | "get">;

function metadata(request: RequestMetadata) {
  return {
    ipAddress: request.ip?.slice(0, 64) || null,
    userAgent: request.get("user-agent")?.slice(0, 512) || null,
  };
}

function newExpiry(days: number) {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
}

function tokenExpiry(minutes: number) {
  return new Date(Date.now() + minutes * 60 * 1000);
}

async function createSession(userId: string, request: RequestMetadata) {
  const refreshToken = createOpaqueToken();
  const session = await prisma.userSession.create({
    data: {
      userId,
      refreshTokenHash: hashRefreshToken(refreshToken),
      ...metadata(request),
      expiresAt: newExpiry(env.REFRESH_TOKEN_TTL_DAYS),
    },
    select: { id: true },
  });
  return {
    accessToken: await createAccessToken(userId, session.id),
    refreshToken,
    sessionId: session.id,
  };
}

export async function register(input: RegistrationInput) {
  const existing = await prisma.user.findFirst({
    where: {
      OR: [
        { email: input.email },
        { username: input.username },
        { mobileNumber: input.mobileNumber },
      ],
    },
    select: { email: true, username: true, mobileNumber: true },
  });
  if (existing) {
    const fields: Record<string, string[]> = {};
    if (existing.email === input.email) fields.email = ["An account with this email already exists."];
    if (existing.username === input.username) fields.username = ["This username is already taken."];
    if (existing.mobileNumber === input.mobileNumber) fields.mobileNumber = ["This mobile number is already in use."];
    throw new AppError(409, "ACCOUNT_EXISTS", "Some account details are already in use.", fields);
  }

  const referrer = input.referralCode
    ? await prisma.referralCode.findUnique({
      where: { code: input.referralCode },
      select: { userId: true, user: { select: { accountStatus: true } } },
    })
    : null;
  if (input.referralCode && (!referrer || referrer.user.accountStatus !== AccountStatus.ACTIVE)) {
    throw new AppError(422, "INVALID_REFERRAL_CODE", "The referral code is not valid.", {
      referralCode: ["Enter a valid referral code or leave this field empty."],
    });
  }

  const passwordHash = await hashPassword(input.password);
  const emailToken = createOpaqueToken();
  const user = await prisma.$transaction(async (transaction) => {
    const created = await transaction.user.create({
      data: {
        uid: createUid(),
        username: input.username,
        email: input.email,
        mobileNumber: input.mobileNumber,
        passwordHash,
        profile: { create: { fullName: input.fullName, country: input.country } },
        referralCode: { create: { code: createReferralCode() } },
        securitySettings: { create: {} },
      },
      select: { id: true, uid: true, username: true, email: true, referralCode: { select: { code: true } } },
    });

    await transaction.emailVerificationToken.create({
      data: { userId: created.id, tokenHash: hashToken(emailToken), expiresAt: tokenExpiry(24 * 60) },
    });

    if (referrer) {
      const ancestors = await transaction.referralRelationship.findMany({
        where: { descendantUserId: referrer.userId, level: { lt: 3 } },
        select: { ancestorUserId: true, level: true },
      });
      await transaction.referralRelationship.createMany({
        data: [
          { ancestorUserId: referrer.userId, descendantUserId: created.id, level: 1 },
          ...ancestors.map((relationship) => ({
            ancestorUserId: relationship.ancestorUserId,
            descendantUserId: created.id,
            level: relationship.level + 1,
          })),
        ],
      });
    }

    await transaction.auditLog.create({
      data: { actorId: created.id, subjectUserId: created.id, action: "USER_REGISTERED" },
    });
    return created;
  });

  const verificationUrl = new URL("/auth/callback", env.WEB_ORIGINS[0]);
  verificationUrl.searchParams.set("token", emailToken);
  const emailDelivery = await sendVerificationEmail(user.email, verificationUrl.toString());

  return {
    user: { id: user.id, uid: user.uid, username: user.username, email: user.email },
    referralCode: user.referralCode?.code,
    emailDelivery,
  };
}

export async function login(identifier: string, password: string, request: RequestMetadata) {
  const normalized = identifier.toLowerCase();
  const user = await prisma.user.findFirst({
    where: {
      OR: [
        { email: normalized },
        { username: normalized },
        { mobileNumber: normalized, phoneVerifiedAt: { not: null } },
      ],
    },
    select: {
      id: true,
      passwordHash: true,
      failedLoginCount: true,
      lockedUntil: true,
      accountStatus: true,
      emailVerifiedAt: true,
      phoneVerifiedAt: true,
      mobileNumber: true,
    },
  });
  const requestInfo = metadata(request);
  const locked = user?.lockedUntil && user.lockedUntil > new Date();
  const validPassword = user && !locked ? await verifyPassword(password, user.passwordHash) : false;
  if (!user || !validPassword || user.accountStatus !== AccountStatus.ACTIVE) {
    if (user && !locked) {
      const nextFailures = user.failedLoginCount + 1;
      await prisma.user.update({
        where: { id: user.id },
        data: {
          failedLoginCount: { increment: 1 },
          ...(nextFailures >= 5 ? { lockedUntil: new Date(Date.now() + 15 * 60 * 1000) } : {}),
        },
      });
    }
    await prisma.loginHistory.create({
      data: { userId: user?.id ?? null, outcome: LoginOutcome.FAILURE, ...requestInfo },
    });
    throw new AppError(401, "INVALID_CREDENTIALS", "Invalid credentials or account temporarily unavailable.");
  }

  const phoneLogin = normalized === user.mobileNumber && Boolean(user.phoneVerifiedAt);
  if (!user.emailVerifiedAt && !phoneLogin) {
    await prisma.loginHistory.create({
      data: { userId: user.id, outcome: LoginOutcome.FAILURE, ...requestInfo },
    });
    throw new AppError(403, "EMAIL_VERIFICATION_REQUIRED", "Verify your email address before signing in.");
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { failedLoginCount: 0, lockedUntil: null },
  });
  await prisma.loginHistory.create({
    data: { userId: user.id, outcome: LoginOutcome.SUCCESS, ...requestInfo },
  });
  const session = await createSession(user.id, request);
  return { ...session };
}

export async function refresh(refreshToken: string, request: RequestMetadata) {
  const previousHash = hashRefreshToken(refreshToken);
  const session = await prisma.userSession.findUnique({
    where: { refreshTokenHash: previousHash },
    include: { user: { select: { id: true, accountStatus: true } } },
  });
  if (!session || session.revokedAt || session.expiresAt <= new Date() || session.user.accountStatus !== AccountStatus.ACTIVE) {
    if (session && !session.revokedAt) {
      await prisma.userSession.update({ where: { id: session.id }, data: { revokedAt: new Date() } });
    }
    throw new AppError(401, "SESSION_EXPIRED", "Your session has expired. Sign in again.");
  }

  const nextRefreshToken = createOpaqueToken();
  const rotated = await prisma.userSession.updateMany({
    where: { id: session.id, refreshTokenHash: previousHash, revokedAt: null, expiresAt: { gt: new Date() } },
    data: {
      refreshTokenHash: hashRefreshToken(nextRefreshToken),
      lastUsedAt: new Date(),
      ...metadata(request),
    },
  });
  if (rotated.count !== 1) {
    await prisma.userSession.updateMany({
      where: { id: session.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    throw new AppError(401, "SESSION_REUSED", "This session is no longer valid. Sign in again.");
  }

  return {
    accessToken: await createAccessToken(session.user.id, session.id),
    refreshToken: nextRefreshToken,
    sessionId: session.id,
  };
}

export async function logout(refreshToken?: string) {
  if (!refreshToken) return;
  await prisma.userSession.updateMany({
    where: { refreshTokenHash: hashRefreshToken(refreshToken), revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function logoutAll(userId: string) {
  await prisma.userSession.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  await prisma.auditLog.create({
    data: { actorId: userId, subjectUserId: userId, action: "ALL_SESSIONS_REVOKED" },
  });
}

export async function listSessions(userId: string, currentSessionId: string) {
  return prisma.userSession.findMany({
    where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { lastUsedAt: "desc" },
    select: {
      id: true,
      userAgent: true,
      ipAddress: true,
      createdAt: true,
      lastUsedAt: true,
      expiresAt: true,
    },
  }).then((sessions) => sessions.map((session) => ({ ...session, current: session.id === currentSessionId })));
}

export async function revokeSession(userId: string, sessionId: string) {
  const result = await prisma.userSession.updateMany({
    where: { id: sessionId, userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  if (!result.count) throw new AppError(404, "SESSION_NOT_FOUND", "Session not found.");
  await prisma.auditLog.create({
    data: { actorId: userId, subjectUserId: userId, action: "SESSION_REVOKED", details: { sessionId } },
  });
}

export async function requestPasswordReset(email: string) {
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, email: true } });
  if (!user) return;
  const token = createOpaqueToken();
  await prisma.passwordResetToken.create({
    data: { userId: user.id, tokenHash: hashToken(token), expiresAt: tokenExpiry(60) },
  });
  const resetUrl = new URL("/reset-password", env.WEB_ORIGINS[0]);
  resetUrl.searchParams.set("token", token);
  await sendPasswordResetEmail(user.email, resetUrl.toString());
}

export async function resetPassword(token: string, password: string) {
  const tokenHash = hashToken(token);
  const record = await prisma.passwordResetToken.findUnique({
    where: { tokenHash },
    select: { id: true, userId: true, expiresAt: true, usedAt: true },
  });
  if (!record || record.usedAt || record.expiresAt <= new Date()) {
    throw new AppError(400, "RESET_TOKEN_INVALID", "This password reset link is invalid or expired.");
  }
  const passwordHash = await hashPassword(password);
  await prisma.$transaction(async (transaction) => {
    const consumed = await transaction.passwordResetToken.updateMany({
      where: { id: record.id, usedAt: null, expiresAt: { gt: new Date() } },
      data: { usedAt: new Date() },
    });
    if (consumed.count !== 1) throw new AppError(400, "RESET_TOKEN_INVALID", "This password reset link is invalid or expired.");
    await transaction.user.update({ where: { id: record.userId }, data: { passwordHash, failedLoginCount: 0, lockedUntil: null } });
    await transaction.userSession.updateMany({
      where: { userId: record.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await transaction.auditLog.create({
      data: { actorId: record.userId, subjectUserId: record.userId, action: "PASSWORD_RESET" },
    });
  });
}

export async function verifyEmail(token: string) {
  const tokenHash = hashToken(token);
  const record = await prisma.emailVerificationToken.findUnique({
    where: { tokenHash },
    select: { id: true, userId: true, expiresAt: true, usedAt: true },
  });
  if (!record || record.usedAt || record.expiresAt <= new Date()) {
    throw new AppError(400, "VERIFICATION_TOKEN_INVALID", "This verification link is invalid or expired.");
  }
  await prisma.$transaction(async (transaction) => {
    const consumed = await transaction.emailVerificationToken.updateMany({
      where: { id: record.id, usedAt: null, expiresAt: { gt: new Date() } },
      data: { usedAt: new Date() },
    });
    if (consumed.count !== 1) throw new AppError(400, "VERIFICATION_TOKEN_INVALID", "This verification link is invalid or expired.");
    await transaction.user.update({
      where: { id: record.userId },
      data: { emailVerifiedAt: new Date() },
    });
    await transaction.auditLog.create({
      data: { actorId: record.userId, subjectUserId: record.userId, action: "EMAIL_VERIFIED" },
    });
  });
}

export async function changePassword(userId: string, sessionId: string, currentPassword: string, newPassword: string, request: RequestMetadata) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { passwordHash: true } });
  if (!user || !(await verifyPassword(currentPassword, user.passwordHash))) {
    throw new AppError(400, "CURRENT_PASSWORD_INVALID", "Current password is incorrect.", {
      currentPassword: ["Current password is incorrect."],
    });
  }
  const refreshToken = createOpaqueToken();
  const nextHash = hashRefreshToken(refreshToken);
  const passwordHash = await hashPassword(newPassword);
  await prisma.$transaction(async (transaction) => {
    await transaction.user.update({ where: { id: userId }, data: { passwordHash } });
    await transaction.userSession.updateMany({
      where: { userId, id: { not: sessionId }, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await transaction.userSession.update({
      where: { id: sessionId, userId },
      data: {
        refreshTokenHash: nextHash,
        lastUsedAt: new Date(),
        expiresAt: newExpiry(env.REFRESH_TOKEN_TTL_DAYS),
        ...metadata(request),
      },
    });
    await transaction.auditLog.create({
      data: { actorId: userId, subjectUserId: userId, action: "PASSWORD_CHANGED" },
    });
  });
  return {
    accessToken: await createAccessToken(userId, sessionId),
    refreshToken,
    sessionId,
  };
}
