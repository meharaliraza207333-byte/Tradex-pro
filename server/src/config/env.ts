import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

function parseTrustProxy(value: string): boolean | number | string {
  if (value === "true") return true;
  if (value === "false") return false;
  if (/^[1-9]\d*$/.test(value)) return Number(value);
  return value;
}

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).optional(),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  DATABASE_URL: z.string().url(),
  WEB_ORIGINS: z.string()
    .default("http://localhost:3000")
    .transform((value) => value.split(",").map((origin) => origin.trim()).filter(Boolean))
    .pipe(z.array(z.string().url()).min(1))
    .refine((origins) => origins.every((origin) => new URL(origin).origin === origin), "Use origins without a path or trailing slash."),
  TRUST_PROXY: z.string().default("loopback").transform(parseTrustProxy),
  ACCESS_TOKEN_SECRET: z.string().min(32),
  REFRESH_TOKEN_SECRET: z.string().min(32),
  CSRF_SECRET: z.string().min(32),
  ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().min(60).default(900),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).default(30),
  EMAIL_HOST: z.string().optional().default(""),
  EMAIL_PORT: z.coerce.number().int().min(1).max(65535).default(587),
  EMAIL_USER: z.string().optional().default(""),
  EMAIL_PASSWORD: z.string().optional().default(""),
  EMAIL_FROM: z.string().optional().default("TradeX Pro <no-reply@example.com>"),
});

const result = schema.safeParse(process.env);
if (!result.success) {
  const details = result.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; ");
  throw new Error(`Invalid backend environment configuration: ${details}`);
}

const smtpValues = [result.data.EMAIL_HOST, result.data.EMAIL_USER, result.data.EMAIL_PASSWORD];
const hasAnySmtpValue = smtpValues.some(Boolean);
const hasAllSmtpValues = smtpValues.every(Boolean);
if (hasAnySmtpValue && !hasAllSmtpValues) {
  throw new Error("EMAIL_HOST, EMAIL_USER, and EMAIL_PASSWORD must be configured together.");
}
if (result.data.NODE_ENV === "production" && !hasAllSmtpValues) {
  throw new Error("Configure an SMTP email provider before starting the API in production.");
}

export const env = {
  ...result.data,
  SMTP_CONFIGURED: hasAllSmtpValues,
};
