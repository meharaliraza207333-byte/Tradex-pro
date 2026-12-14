"use client";

import { useState, type FormEvent } from "react";
import { ApiError, apiRequest } from "@/lib/api-client";
import { AuthField } from "./AuthFrame";

export function ForgotPasswordForm() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setError("");
    const email = new FormData(event.currentTarget).get("email");
    try {
      const response = await apiRequest<null>("/api/v1/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email }),
      });
      setMessage(response.message);
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "The recovery service is unavailable.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <form onSubmit={submit} className="mt-5">
        <AuthField label="Email" name="email" type="email" autoComplete="email" />
        {error && <p role="alert" className="mt-3 text-sm text-[#f6465d]">{error}</p>}
        <button disabled={busy} className="mt-4 h-11 w-full rounded bg-[var(--accent)] font-semibold text-[#0b0e11] disabled:opacity-60">
          {busy ? "Submitting..." : "Send reset instructions"}
        </button>
      </form>
      {message && <p role="status" className="mt-4 text-sm muted">{message}</p>}
    </>
  );
}
