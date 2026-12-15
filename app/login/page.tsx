import { AuthFrame } from "@/components/auth/AuthFrame";
import { LoginForm } from "@/components/auth/LoginForm";
export const instant = false;
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ message?: string; error?: string }> }) {
  const query = await searchParams;
  return (
    <AuthFrame title="Welcome back" subtitle="Sign in to your TradeX Pro account.">
      {query.error === "backend" && <p role="alert" className="mb-4 text-sm text-[#f6465d]">Authentication service configuration is unavailable. Set a valid server-side API_INTERNAL_URL to the Render Express service origin in Vercel.</p>}
      <LoginForm emailVerified={query.message === "verified"} />
    </AuthFrame>
  );
}
