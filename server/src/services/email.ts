import nodemailer from "nodemailer";
import { env } from "../config/env.js";

const transporter = env.SMTP_CONFIGURED
  ? nodemailer.createTransport({
      host: env.EMAIL_HOST,
      port: env.EMAIL_PORT,
      secure: env.EMAIL_PORT === 465,
      auth: { user: env.EMAIL_USER, pass: env.EMAIL_PASSWORD },
    })
  : null;

async function deliver(to: string, subject: string, text: string, previewUrl: string) {
  if (transporter) {
    await transporter.sendMail({ from: env.EMAIL_FROM, to, subject, text });
    return "smtp" as const;
  }
  if (!["development", "test"].includes(env.NODE_ENV)) {
    throw new Error("Email delivery is not configured.");
  }
  console.info(`[development email preview] To: ${to}\nSubject: ${subject}\n${previewUrl}`);
  return "console" as const;
}

export function sendVerificationEmail(to: string, link: string) {
  return deliver(
    to,
    "Verify your TradeX Pro email",
    `Use this one-time link to verify your email address: ${link}\n\nIf you did not create an account, ignore this message.`,
    link,
  );
}

export function sendPasswordResetEmail(to: string, link: string) {
  return deliver(
    to,
    "Reset your TradeX Pro password",
    `Use this one-time link to choose a new password: ${link}\n\nIf you did not request a reset, ignore this message.`,
    link,
  );
}
