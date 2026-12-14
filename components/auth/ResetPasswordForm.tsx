"use client";

import { useState, type FormEvent } from "react";
import { ApiError, apiRequest } from "@/lib/api-client";
import { AuthField } from "./AuthFrame";

export function ResetPasswordForm({ token: initialToken = "" }: { token?: string }) {
  const [token, setToken] = useState(initialToken);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setError("");
    const values = new FormData(event.currentTarget);
    const password = String(values.get("password") ?? "");
    const confirmPassword = String(values.get("confirmPassword") ?? "");
    if (!token) {
      setError("This reset link is invalid or expired. Request a new one.");
      setBusy(false);
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      setBusy(false);
      return;
    }
    try {
      const response = await apiRequest<null>("/api/v1/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({ token, password, confirmPassword }),
      });
      setMessage(response.message);
      setToken("");
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "The password reset service is unavailable.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {!token && !message && <p className="mb-4 text-sm muted">Open this page using the reset link from your email or development server log.</p>}
      <form onSubmit={submit} className="mt-5 space-y-4">
        <AuthField label="New password" name="password" type="password" autoComplete="new-password" />
        <AuthField label="Confirm password" name="confirmPassword" type="password" autoComplete="new-password" />
        {error && <p role="alert" className="text-sm text-[#f6465d]">{error}</p>}
        {message && <p role="status" className="text-sm text-[#0ecb81]">{message}</p>}
        <button disabled={busy || !token} className="h-11 w-full rounded bg-[var(--accent)] font-semibold text-[#0b0e11] disabled:opacity-60">
          {busy ? "Updating..." : "Update password"}
        </button>
      </form>
    </>
  );
}
