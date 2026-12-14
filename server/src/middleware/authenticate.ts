import type { RequestHandler } from "express";
import { AccountStatus } from "../generated/prisma/client.js";
import { prisma } from "../config/prisma.js";
import { AppError } from "../errors/app-error.js";
import { ACCESS_COOKIE } from "../utils/cookies.js";
import { verifyAccessToken } from "../utils/security.js";

export const authenticate: RequestHandler = async (request, _response, next) => {
  try {
    const token = request.cookies[ACCESS_COOKIE];
    if (!token) throw new AppError(401, "UNAUTHORIZED", "Authentication required.");
    const claims = await verifyAccessToken(token);
    const session = await prisma.userSession.findFirst({
      where: {
        id: claims.sessionId,
        userId: claims.userId,
        revokedAt: null,
        expiresAt: { gt: new Date() },
        user: { accountStatus: AccountStatus.ACTIVE },
      },
      select: { id: true, userId: true },
    });
    if (!session) throw new AppError(401, "UNAUTHORIZED", "Authentication required.");
    request.auth = { userId: session.userId, sessionId: session.id };
    next();
  } catch (error) {
    next(error instanceof AppError ? error : new AppError(401, "UNAUTHORIZED", "Authentication required."));
  }
};
