import { z } from "zod";

const password = z.string().min(8).max(128);
const email = z.string().trim().email().max(320).transform((value) => value.toLowerCase());
const phone = z.string().trim().regex(/^\+[1-9]\d{7,14}$/, "Use a phone number in international format, such as +14155550123.");

export const registerSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  username: z.string().trim().toLowerCase().regex(/^[a-z0-9_]{3,24}$/),
  email,
  mobileNumber: phone,
  password,
  confirmPassword: z.string(),
  country: z.string().trim().min(2).max(80),
  referralCode: z.string().trim().toUpperCase().max(20).optional().default(""),
  termsAccepted: z.literal(true),
}).strict().refine((value) => value.password === value.confirmPassword, {
  path: ["confirmPassword"],
  message: "Passwords do not match.",
});

export const loginSchema = z.object({
  identifier: z.string().trim().min(3).max(320),
  password: z.string().min(1).max(128),
}).strict();

export const forgotPasswordSchema = z.object({
  email,
}).strict();

export const tokenSchema = z.object({
  token: z.string().min(32).max(256),
}).strict();

export const resetPasswordSchema = z.object({
  token: z.string().min(32).max(256),
  password,
  confirmPassword: z.string(),
}).strict().refine((value) => value.password === value.confirmPassword, {
  path: ["confirmPassword"],
  message: "Passwords do not match.",
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: password,
  confirmPassword: z.string(),
}).strict().refine((value) => value.newPassword === value.confirmPassword, {
  path: ["confirmPassword"],
  message: "Passwords do not match.",
}).refine((value) => value.currentPassword !== value.newPassword, {
  path: ["newPassword"],
  message: "Choose a password different from your current password.",
});

export const profilePatchSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  country: z.string().trim().min(2).max(80).optional(),
  profilePictureUrl: z.string().trim().url().max(2048).refine((value) => /^https?:\/\//i.test(value)).nullable().optional(),
}).strict().refine((value) => Object.keys(value).length > 0, {
  message: "Provide at least one profile field to update.",
});

export const usernameSchema = z.string().trim().toLowerCase().regex(/^[a-z0-9_]{3,24}$/);

export const walletTypeSchema = z.enum(["FUNDING", "TRADING", "INVESTMENT", "EARNINGS", "COMMISSION"]);
export const walletTransferSchema = z.object({
  sourceWalletType: walletTypeSchema,
  destinationWalletType: walletTypeSchema,
  amount: z.string().regex(/^(?:0|[1-9]\d{0,19})(?:\.\d{1,18})?$/, "Enter a decimal amount with up to 18 fractional digits."),
  idempotencyKey: z.string().min(16).max(128).regex(/^[A-Za-z0-9._:-]+$/),
}).strict().refine((value) => value.sourceWalletType !== value.destinationWalletType, {
  path: ["destinationWalletType"],
  message: "Choose a different destination wallet.",
});
export const walletHistoryLimitSchema = z.coerce.number().int().min(1).max(100).default(50);

export type RegistrationInput = z.infer<typeof registerSchema>;
export type ProfilePatchInput = z.infer<typeof profilePatchSchema>;
