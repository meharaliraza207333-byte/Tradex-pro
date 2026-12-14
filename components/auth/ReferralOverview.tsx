"use client";

import { useEffect, useState } from "react";
import { Copy, Users } from "lucide-react";
import { ApiError, apiRequest } from "@/lib/api-client";

type ReferralInfo = {
  uid: string;
  referralCode: string;
  tree: { level: number; referrals: { uid: string; username: string; fullName: string | null; joinedAt: string }[] }[];
  counts: { level: number; count: number }[];
};

export function ReferralOverview() {
  const [info, setInfo] = useState<ReferralInfo | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    apiRequest<ReferralInfo>("/api/v1/users/referral-info").then(({ data }) => {
      if (active) setInfo(data);
    }).catch((failure: unknown) => {
      if (active) setError(failure instanceof ApiError ? failure.message : "Could not load referral information.");
    }).finally(() => {
      if (active) setBusy(false);
    });
    return () => { active = false; };
  }, []);

  async function copyLink() {
    if (!info) return;
    const link = `${window.location.origin}/register?ref=${encodeURIComponent(info.referralCode)}`;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Clipboard access was denied. Copy your referral code instead.");
    }
  }

  return (
    <div className="mx-auto max-w-6xl p-4 sm:p-6">
      <div className="mb-5">
        <p className="text-xs font-semibold uppercase tracking-wide accent">Account network</p>
        <h1 className="mt-1 text-2xl font-bold">Referral & team</h1>
        <p className="mt-1 text-sm muted">Referral relationships are informational only; no rewards or commissions are created.</p>
      </div>
      {error && <p role="alert" className="mb-3 rounded border border-[#f6465d]/40 bg-[#f6465d]/10 p-3 text-sm text-[#f6465d]">{error}</p>}
      {busy && <p className="text-sm muted">Loading referral information...</p>}
      {info && (
        <>
          <section className="panel flex flex-col justify-between gap-4 rounded-lg p-5 sm:flex-row sm:items-center">
            <div><p className="text-xs muted">Your referral code</p><p className="mt-1 font-mono text-xl font-bold">{info.referralCode}</p><p className="mt-1 text-xs muted">Account UID {info.uid}</p></div>
            <button type="button" onClick={copyLink} className="inline-flex h-10 items-center justify-center gap-2 rounded bg-[var(--accent)] px-4 text-sm font-semibold text-[#0b0e11]"><Copy size={15} />{copied ? "Copied" : "Copy invite link"}</button>
          </section>
          <section className="mt-3 grid gap-3 md:grid-cols-3">
            {info.tree.map(({ level, referrals }) => (
              <div key={level} className="panel rounded-lg p-5">
                <div className="flex items-center justify-between"><h2 className="font-semibold">Level {level}</h2><span className="flex items-center gap-1 text-xs muted"><Users size={14} />{referrals.length}</span></div>
                {referrals.length
                  ? <div className="mt-4 space-y-3">{referrals.map((person) => <div key={person.uid} className="border-t border-[var(--border)] pt-3"><p className="truncate text-sm font-medium">{person.fullName ?? person.username}</p><p className="mt-1 text-xs muted">@{person.username} · UID {person.uid}</p></div>)}</div>
                  : <p className="mt-4 text-sm muted">No referrals at this level.</p>}
              </div>
            ))}
          </section>
        </>
      )}
    </div>
  );
}
