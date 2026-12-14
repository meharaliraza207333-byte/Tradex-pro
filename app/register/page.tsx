import { AuthFrame } from "@/components/auth/AuthFrame";
import { RegisterForm } from "@/components/auth/RegisterForm";
export const instant = false;
export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ ref?: string | string[] }> }) {
  const query = await searchParams;
  const referralCode = Array.isArray(query.ref) ? query.ref[0] ?? "" : query.ref ?? "";
  return (
    <AuthFrame title="Create your account" subtitle="Your account is secured by TradeX Pro authentication.">
      <RegisterForm defaultReferralCode={referralCode} />
    </AuthFrame>
  );
}
