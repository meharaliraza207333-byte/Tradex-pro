import Link from "next/link";
import { AuthFrame } from "@/components/auth/AuthFrame";
import { ForgotPasswordForm } from "@/components/auth/ForgotPasswordForm";
export default function ForgotPasswordPage() {
  return (
    <AuthFrame title="Reset password" subtitle="Request a one-time password reset link.">
      <Link href="/login" className="mb-2 inline-block text-sm accent">← Back to sign in</Link>
      <ForgotPasswordForm />
    </AuthFrame>
  );
}
