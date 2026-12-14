import { AuthFrame } from "@/components/auth/AuthFrame";
import { LoginForm } from "@/components/auth/LoginForm";
export const instant = false;
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ message?: string; error?: string }> }) {
  const query = await searchParams;
  return (
    <AuthFrame title="Welcome back" subtitle="Sign in to your TradeX Pro account.">
      {query.error === "backend" && <p role="alert" className="mb-4 text-sm text-[#f6465d]">Authentication is unavailable because API_INTERNAL_URL is not configured.</p>}
      <LoginForm emailVerified={query.message === "verified"} />
    </AuthFrame>
  );
}
