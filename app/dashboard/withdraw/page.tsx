"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { apiRequest, ApiError } from "@/lib/api-client";
import { PageHeader } from "@/components/shared/PageHeader";

export default function WithdrawPage() {
  const [message, setMessage] = useState("Checking the withdrawal service…");
  const [loading, setLoading] = useState(true);
  const check = useCallback(async () => {
    setLoading(true);
    try {
      await apiRequest("/api/v1/withdrawals/history");
      setMessage("Withdrawal processing and its review workflow are not configured.");
    } catch (error) {
      setMessage(error instanceof ApiError ? error.message : "The withdrawal service could not be reached.");
    } finally { setLoading(false); }
  }, []);
  useEffect(() => { const timer = window.setTimeout(() => void check(), 0); return () => window.clearTimeout(timer); }, [check]);

  return <main className="mx-auto max-w-5xl p-4 sm:p-6">
    <PageHeader title="USDT Withdrawal" description="Withdrawal fees and net amounts must be calculated and authorized by the backend." action={<span className="rounded border border-[var(--negative)]/40 bg-[var(--negative)]/10 px-3 py-1.5 text-[10px] font-bold tracking-wider negative">WITHDRAWALS DISABLED</span>} />
    <section className="panel rounded-lg border border-[var(--negative)]/30 p-4 sm:p-5"><div className="flex items-start gap-3"><AlertTriangle className="mt-0.5 shrink-0 negative" size={18}/><div className="min-w-0 flex-1"><h2 className="text-sm font-semibold">Withdrawal requests are unavailable</h2><p role="status" className="mt-1 text-sm muted">{message}</p><p className="mt-2 text-xs muted">Database accounting, KYC eligibility, Finance Admin authorization, custody, and settlement verification must pass review before withdrawals can be enabled.</p></div><button type="button" onClick={() => void check()} disabled={loading} aria-label="Check withdrawal availability again" className="grid size-9 shrink-0 place-items-center rounded border border-[var(--border)] muted hover:bg-[var(--elevated)]"><RefreshCw size={15} className={loading ? "animate-spin" : ""}/></button></div></section>
    <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_320px]"><section className="panel rounded-lg p-5"><h2 className="font-semibold">Withdrawal details</h2><label className="mt-4 block text-xs muted">Asset<select disabled value="USDT" className="mt-2 h-11 w-full rounded border border-[var(--border)] bg-[var(--background)] px-3 text-sm text-[var(--foreground)]"><option>USDT</option></select></label><label className="mt-4 block text-xs muted">Network<select disabled value="" className="mt-2 h-11 w-full rounded border border-[var(--border)] bg-[var(--background)] px-3 text-sm text-[var(--foreground)]"><option value="">No enabled network</option></select></label><label className="mt-4 block text-xs muted">Destination address<input disabled placeholder="Available after network verification" className="mt-2 h-11 w-full rounded border border-[var(--border)] bg-[var(--background)] px-3 text-sm text-[var(--foreground)] placeholder:text-[var(--muted)]"/></label><label className="mt-4 block text-xs muted">Amount<input disabled inputMode="decimal" placeholder="Withdrawal requests are disabled" className="mt-2 h-11 w-full rounded border border-[var(--border)] bg-[var(--background)] px-3 text-sm text-[var(--foreground)] placeholder:text-[var(--muted)]"/></label><button type="button" disabled className="mt-5 h-11 w-full rounded bg-[var(--accent)] text-sm font-semibold text-[#0b0e11] opacity-50">Request withdrawal unavailable</button><p className="mt-3 text-xs muted">No balance is reserved or deducted. No fee or net amount is estimated in the browser.</p></section>
      <aside className="panel rounded-lg p-5"><h2 className="font-semibold">Withdrawal history</h2><p className="mt-3 text-sm muted">History is unavailable until the authenticated database workflow is verified. No requests are assumed to exist or not exist.</p><div className="mt-4 space-y-2 text-xs"><p className="flex justify-between gap-2"><span className="muted">Review queue</span><b className="muted">NOT_CONFIGURED</b></p><p className="flex justify-between gap-2"><span className="muted">Custody broadcast</span><b className="muted">DISABLED</b></p><p className="flex justify-between gap-2"><span className="muted">Settlement verification</span><b className="muted">NOT_VERIFIED</b></p></div></aside></div>
  </main>;
}
