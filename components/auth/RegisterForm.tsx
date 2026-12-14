"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { ApiError, apiRequest } from "@/lib/api-client";
import { AuthField } from "./AuthFrame";

export function RegisterForm({ defaultReferralCode = "" }: { defaultReferralCode?: string }) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [referralCode, setReferralCode] = useState(defaultReferralCode.toUpperCase());

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setNotice("");
    setError("");
    setFieldErrors({});
    const form = event.currentTarget;
    const formData = new FormData(form);
    try {
      const response = await apiRequest<{ user: { uid: string }; emailDelivery: "smtp" | "console" }>("/api/v1/auth/register", {
        method: "POST",
        body: JSON.stringify({
          fullName: formData.get("fullName"),
          username: formData.get("username"),
          email: formData.get("email"),
          mobileNumber: formData.get("mobileNumber"),
          password: formData.get("password"),
          confirmPassword: formData.get("confirmPassword"),
          country: formData.get("country"),
          referralCode: formData.get("referralCode"),
          termsAccepted: formData.get("termsAccepted") === "on",
        }),
      });
      setNotice(response.message);
      form.reset();
    } catch (failure) {
      if (failure instanceof ApiError) {
        setError(failure.message);
        setFieldErrors(failure.fieldErrors ?? {});
      } else {
        setError("The registration service is unavailable.");
      }
    } finally {
      setBusy(false);
    }
  }

  const fieldError = (name: string) => fieldErrors[name]?.[0];
  return (
    <>
      {notice && <p role="status" className="mb-4 rounded border border-[#0ecb81]/40 bg-[#0ecb81]/10 p-3 text-sm text-[#0ecb81]">{notice} <Link href="/login" className="ml-1 underline">Sign in</Link></p>}
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <AuthField label="Full name" name="fullName" autoComplete="name" error={fieldError("fullName")} />
        <AuthField label="Username" name="username" autoComplete="username" error={fieldError("username")} />
        <AuthField label="Email" name="email" type="email" autoComplete="email" error={fieldError("email")} />
        <AuthField label="Mobile number" name="mobileNumber" type="tel" autoComplete="tel" placeholder="+14155550123" error={fieldError("mobileNumber")} />
        <AuthField label="Country" name="country" autoComplete="country-name" error={fieldError("country")} />
        <label className="block text-xs font-medium muted">
          Referral code (optional)
          <input
            name="referralCode"
            value={referralCode}
            onChange={(event) => setReferralCode(event.target.value.toUpperCase())}
            aria-invalid={Boolean(fieldError("referralCode"))}
            className="mt-1.5 h-11 w-full rounded border border-[var(--border)] bg-[var(--background)] px-3 text-sm text-[var(--foreground)] outline-none focus:border-[var(--accent)]"
          />
          {fieldError("referralCode") && <span className="mt-1 block text-xs text-[#f6465d]">{fieldError("referralCode")}</span>}
        </label>
        <AuthField label="Password" name="password" type="password" autoComplete="new-password" error={fieldError("password")} />
        <AuthField label="Confirm password" name="confirmPassword" type="password" autoComplete="new-password" error={fieldError("confirmPassword")} />
        <label className="col-span-full flex gap-2 text-xs muted">
          <input name="termsAccepted" type="checkbox" required className="accent-[var(--accent)]" />
          I accept the Terms of Service and Privacy Policy.
        </label>
        {error && <p role="alert" className="col-span-full text-sm text-[#f6465d]">{error}</p>}
        <button disabled={busy} className="col-span-full h-11 rounded bg-[var(--accent)] font-semibold text-[#0b0e11] disabled:opacity-60">
          {busy ? "Creating account..." : "Create account"}
        </button>
      </form>
      <p className="mt-4 text-sm muted">Already registered? <Link href="/login" className="accent">Sign in</Link></p>
    </>
  );
}
