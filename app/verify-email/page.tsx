import { AuthFrame } from "@/components/auth/AuthFrame";
import { VerifyEmail } from "@/components/auth/VerifyEmail";

export const instant = false;

export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  const query = await searchParams;
  const token = Array.isArray(query.token) ? query.token[0] ?? "" : query.token ?? "";
  return (
    <AuthFrame title="Verify your email" subtitle="Confirm the email address linked to your TradeX Pro account.">
      <VerifyEmail token={token} />
    </AuthFrame>
  );
}
