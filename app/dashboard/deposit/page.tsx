"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Copy, QrCode, RefreshCw } from "lucide-react";
import { apiRequest, ApiError } from "@/lib/api-client";
import { PageHeader } from "@/components/shared/PageHeader";

export default function DepositPage() {
  const [message, setMessage] = useState("Checking the deposit service…");
  const [loading, setLoading] = useState(true);
  const check = useCallback(async () => {
    setLoading(true);
    try {
      await apiRequest("/api/v1/deposits/networks");
      setMessage("No active deposit network was returned. Address assignment remains unavailable until a provider and network are approved.");
    } catch (error) {
      setMessage(error instanceof ApiError ? error.message : "The deposit service could not be reached.");
    } finally { setLoading(false); }
  }, []);
  useEffect(() => { const timer = window.setTimeout(() => void check(), 0); return () => window.clearTimeout(timer); }, [check]);

  return <main className="mx-auto max-w-5xl p-4 sm:p-6">
    <PageHeader title="USDT Deposit" description="Deposit availability is determined by verified network and custody configuration." action={<span className="rounded border border-[var(--negative)]/40 bg-[var(--negative)]/10 px-3 py-1.5 text-[10px] font-bold tracking-wider negative">DEPOSITS DISABLED</span>} />
    <section className="panel rounded-lg border border-[var(--negative)]/30 p-4 sm:p-5"><div className="flex items-start gap-3"><AlertTriangle className="mt-0.5 shrink-0 negative" size={18}/><div className="min-w-0 flex-1"><h2 className="text-sm font-semibold">No verified deposit address is available</h2><p role="status" className="mt-1 text-sm muted">{message}</p><p className="mt-2 text-xs muted">TRC20 and BEP20 are not configured with verified chain identifiers, token contracts, confirmation requirements, or an approved custody provider. No address has been generated.</p></div><button type="button" onClick={() => void check()} disabled={loading} aria-label="Check deposit availability again" className="grid size-9 shrink-0 place-items-center rounded border border-[var(--border)] muted hover:bg-[var(--elevated)]"><RefreshCw size={15} className={loading ? "animate-spin" : ""}/></button></div></section>
    <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_300px]"><section className="panel rounded-lg p-5"><h2 className="font-semibold">Deposit network</h2><label className="mt-4 block text-xs muted">Asset<select disabled value="USDT" className="mt-2 h-11 w-full rounded border border-[var(--border)] bg-[var(--background)] px-3 text-sm text-[var(--foreground)]"><option>USDT</option></select></label><label className="mt-4 block text-xs muted">Network<select disabled value="" className="mt-2 h-11 w-full rounded border border-[var(--border)] bg-[var(--background)] px-3 text-sm text-[var(--foreground)]"><option value="">No enabled network</option></select></label><div className="mt-4 rounded border border-dashed border-[var(--border)] bg-[var(--background)] p-4"><p className="text-xs muted">Deposit address</p><p className="mt-2 break-all font-mono text-sm muted">Unavailable until a verified provider assigns an address.</p><button type="button" disabled className="mt-3 flex h-10 items-center gap-2 rounded border border-[var(--border)] px-3 text-xs muted opacity-50"><Copy size={14}/>Copy address</button></div><div className="mt-4 rounded border border-[var(--border)] p-4"><h3 className="text-sm font-medium">Network safety</h3><p className="mt-2 text-xs leading-5 muted">Only send assets after the application displays a verified address and required confirmation details. No network transfer should be attempted from this disabled page.</p></div></section>
      <aside className="panel flex flex-col items-center rounded-lg p-5 text-center"><QrCode size={22} className="muted"/><h2 className="mt-3 text-sm font-semibold">Deposit QR</h2><div className="mt-4 grid aspect-square w-full max-w-48 place-items-center rounded border border-dashed border-[var(--border)] bg-[var(--background)]"><span className="px-5 text-xs muted">QR unavailable without an assigned address</span></div><p className="mt-3 text-[11px] muted">No address or QR code is generated in demo or disabled mode.</p></aside></div>
    <section className="panel mt-4 rounded-lg p-5"><div className="flex items-center justify-between gap-3"><h2 className="font-semibold">Recent deposits</h2><span className="text-[10px] font-bold muted">NOT_VERIFIED</span></div><p className="mt-3 text-sm muted">Deposit history is unavailable because the deposit provider and database integration have not been verified. This is not a confirmed empty history.</p><Link href="/dashboard/wallet" className="mt-4 inline-flex text-xs accent">View wallet status</Link></section>
  </main>;
}
