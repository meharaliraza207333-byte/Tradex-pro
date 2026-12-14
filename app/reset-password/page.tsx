import Link from "next/link";
import { AuthFrame } from "@/components/auth/AuthFrame";
import { ResetPasswordForm } from "@/components/auth/ResetPasswordForm";
export const instant = false;

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  const query = await searchParams;
  const token = Array.isArray(query.token) ? query.token[0] ?? "" : query.token ?? "";
  return (
    <AuthFrame title="Choose a new password" subtitle="Reset links are one-time use and expire after one hour.">
      <ResetPasswordForm token={token} />
      <Link href="/login" className="mt-4 block text-sm accent">Return to sign in</Link>
    </AuthFrame>
  );
}
