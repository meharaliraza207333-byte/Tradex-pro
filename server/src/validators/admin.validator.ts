import { z } from "zod";

export const adminIdSchema = z.string().uuid();
export const adminListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(1_000_000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  q: z.string().trim().min(1).max(40).optional(),
}).passthrough();
export const adminAuditQuerySchema = adminListQuerySchema.extend({
  module: z.string().trim().min(1).max(40).optional(),
  action: z.string().trim().min(1).max(80).optional(),
}).passthrough();
export const adminRoleAssignmentSchema = z.object({
  roleName: z.enum(["FINANCE_ADMIN", "KYC_ADMIN", "SUPPORT_ADMIN", "TRADING_ADMIN", "CONTENT_ADMIN", "READ_ONLY_ADMIN"]),
  expiresAt: z.string().datetime({ offset: true }).optional(),
  reason: z.string().trim().min(8).max(500),
}).strict();
