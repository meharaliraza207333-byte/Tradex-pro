import type { RequestHandler } from "express";
import { AppError } from "../errors/app-error.js";
import { getUserAuthorization } from "../services/rbac.service.js";

export const authenticateUser: RequestHandler = (request, response, next) => {
  if (!request.auth?.userId) {
    next(new AppError(401, "UNAUTHORIZED", "Authentication required."));
    return;
  }
  next();
};

export function requireRole(roleName: string): RequestHandler {
  return async (request, _response, next) => {
    try {
      const userId = request.auth?.userId;
      if (!userId) throw new AppError(401, "UNAUTHORIZED", "Authentication required.");
      const authorization = await getUserAuthorization(userId);
      if (!authorization.roles.includes(roleName)) throw new AppError(403, "FORBIDDEN", "You do not have access to this resource.");
      request.adminAuthorization = authorization;
      next();
    } catch (error) { next(error); }
  };
}

export function requirePermission(permissionKey: string): RequestHandler {
  return async (request, _response, next) => {
    try {
      const userId = request.auth?.userId;
      if (!userId) throw new AppError(401, "UNAUTHORIZED", "Authentication required.");
      const authorization = await getUserAuthorization(userId);
      if (!authorization.permissions.includes(permissionKey)) throw new AppError(403, "FORBIDDEN", "You do not have the required permission.");
      request.adminAuthorization = authorization;
      next();
    } catch (error) { next(error); }
  };
}

export const requireSuperAdmin = requireRole("SUPER_ADMIN");
