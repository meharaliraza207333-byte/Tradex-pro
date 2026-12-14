"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ApiError, apiRequest } from "@/lib/api-client";
import { AuthField } from "./AuthFrame";

export function LoginForm({ emailVerified = false }: { emailVerified?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const formData = new FormData(event.currentTarget);
    try {
      await apiRequest("/api/v1/auth/login", {
        method: "POST",
        body: JSON.stringify({
          identifier: formData.get("identifier"),
          password: formData.get("password"),
        }),
      });
      router.replace("/dashboard");
      router.refresh();
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "The authentication service is unavailable.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {emailVerified && <p className="mb-4 text-sm text-[#0ecb81]">Email verified. You can now sign in.</p>}
      <form onSubmit={submit} className="space-y-4">
        <AuthField label="Email, username or verified phone" name="identifier" autoComplete="username" />
        <AuthField label="Password" name="password" type="password" autoComplete="current-password" />
        {error && <p role="alert" className="text-sm text-[#f6465d]">{error}</p>}
        <button disabled={busy} className="h-11 w-full rounded bg-[var(--accent)] font-semibold text-[#0b0e11] disabled:opacity-60">
          {busy ? "Signing in..." : "Sign in"}
        </button>
      </form>
      <div className="mt-4 flex justify-between text-sm">
        <Link href="/forgot-password" className="accent">Forgot password?</Link>
        <Link href="/register" className="muted">Create account</Link>
      </div>
    </>
  );
}
