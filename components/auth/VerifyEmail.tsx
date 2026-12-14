"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ApiError, apiRequest } from "@/lib/api-client";

export function VerifyEmail({ token }: { token: string }) {
  const [message, setMessage] = useState(token ? "Verifying your email..." : "This verification link is missing its token.");
  const [verified, setVerified] = useState(false);

  useEffect(() => {
    if (!token) return;
    let active = true;
    apiRequest<null>("/api/v1/auth/verify-email", {
      method: "POST",
      body: JSON.stringify({ token }),
    }).then((response) => {
      if (!active) return;
      setMessage(response.message);
      setVerified(true);
    }).catch((failure: unknown) => {
      if (!active) return;
      setMessage(failure instanceof ApiError ? failure.message : "The verification service is unavailable.");
    });
    return () => { active = false; };
  }, [token]);

  return (
    <div className="mt-5">
      <p role="status" className={`text-sm ${verified ? "text-[#0ecb81]" : "muted"}`}>{message}</p>
      {verified && <Link href="/login?message=verified" className="mt-4 inline-flex h-10 items-center rounded bg-[var(--accent)] px-4 text-sm font-semibold text-[#0b0e11]">Continue to sign in</Link>}
    </div>
  );
}
