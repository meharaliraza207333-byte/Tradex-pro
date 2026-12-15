"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeftRight, CheckCircle2, LoaderCircle } from "lucide-react";
import { ApiError, apiRequest } from "@/lib/api-client";
import { PageHeader } from "@/components/shared/PageHeader";

const types = ["FUNDING", "TRADING", "INVESTMENT", "EARNINGS", "COMMISSION"] as const;
type WalletType = (typeof types)[number];
type Summary = { wallets: Array<{ type: WalletType; available: string; status: string }>; transferEnabled: boolean };

export default function WalletTransferPage() {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [source, setSource] = useState<WalletType>("FUNDING");
  const [destination, setDestination] = useState<WalletType>("TRADING");
  const [amount, setAmount] = useState("");
  const [reference, setReference] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const wallet = summary?.wallets.find((item) => item.type === source);

  async function load() {
    setLoading(true);
    setError("");
    try { setSummary((await apiRequest<Summary>("/api/v1/wallets")).data); }
    catch (e) { setError(e instanceof ApiError ? e.message : "Wallet data is unavailable."); }
    finally { setLoading(false); }
  }
  useEffect(() => { const timer = window.setTimeout(() => void load(), 0); return () => window.clearTimeout(timer); }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSubmitting(true); setError("");
    try {
      const result = await apiRequest<{ transactionReference: string }>("/api/v1/wallets/internal-transfer", {
        method: "POST", body: JSON.stringify({ sourceWalletType: source, destinationWalletType: destination, amount, idempotencyKey: crypto.randomUUID() }),
      });
      setReference(result.data.transactionReference); setConfirm(false); setAmount(""); await load();
    } catch (e) { setError(e instanceof ApiError ? e.message : "Transfer request failed."); }
    finally { setSubmitting(false); }
  }

  return <main className="mx-auto max-w-3xl p-4 sm:p-6"><PageHeader title="Internal wallet transfer" description="Authenticated internal ledger movement. No blockchain transaction is involved." action={<Link className="text-sm accent" href="/dashboard/wallet">Wallet overview</Link>} />
    {error && <p role="alert" className="mb-4 rounded border border-[var(--negative)]/40 bg-[var(--negative)]/10 p-3 text-sm negative">{error}</p>}
    {reference && <div role="status" className="mb-4 flex items-start gap-3 rounded border border-[var(--positive)]/40 bg-[var(--positive)]/10 p-4 text-sm positive"><CheckCircle2 size={18} /><span>Ledger transfer recorded. Reference: <b className="font-mono">{reference}</b></span></div>}
    <form className="panel rounded-lg p-5 sm:p-7" onSubmit={(event) => { event.preventDefault(); setConfirm(true); }}>
      {loading ? <div className="flex items-center gap-2 py-8 text-sm muted"><LoaderCircle className="animate-spin" size={18} />Loading your wallets…</div> : !summary ? <p className="py-8 text-sm muted">Wallet service unavailable. Transfers are disabled until authenticated account data can be loaded.</p> : !summary.transferEnabled ? <p className="rounded border border-[var(--border)] bg-[var(--surface)] p-4 text-sm muted">Internal transfer is temporarily disabled until the isolated wallet/ledger database integration checks pass. No transfer request can be submitted.</p> : <>
        <label className="block text-sm muted">From wallet<select value={source} onChange={(e) => { const next = e.target.value as WalletType; setSource(next); setDestination(types.find((item) => item !== next)!); }} className="mt-2 h-12 w-full rounded border border-[var(--border)] bg-[var(--background)] px-3 text-[var(--foreground)]">{types.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
        <p className="mt-2 text-xs muted">Available: {wallet?.available ?? "—"} USDT · server validates current balance and route</p>
        <label className="mt-5 block text-sm muted">To wallet<select value={destination} onChange={(e) => setDestination(e.target.value as WalletType)} className="mt-2 h-12 w-full rounded border border-[var(--border)] bg-[var(--background)] px-3 text-[var(--foreground)]">{types.filter((item) => item !== source).map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
        <label className="mt-5 block text-sm muted">Amount (USDT)<input required inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" className="mt-2 h-12 w-full rounded border border-[var(--border)] bg-[var(--background)] px-3 text-[var(--foreground)]" /></label>
        <div className="mt-6 rounded border border-[var(--border)] bg-[var(--surface)] p-4 text-sm"><p className="font-semibold">Transfer preview</p><p className="mt-2 muted">{source} → {destination}</p><p className="mt-1">{amount || "0"} USDT</p><p className="mt-2 text-xs muted">Preview only. Server rules and available balance are checked when submitted.</p></div>
        <button type="submit" disabled={!wallet || wallet.status !== "ACTIVE" || !amount || amount === "0"} className="mt-5 flex h-12 w-full items-center justify-center gap-2 rounded bg-[var(--accent)] font-semibold text-[#0b0e11] disabled:opacity-50"><ArrowLeftRight size={17} />Review transfer</button>
      </>}
    </form>
    {confirm && <div className="fixed inset-0 z-[70] grid place-items-center bg-black/70 p-4" role="dialog" aria-modal="true" aria-labelledby="confirm-transfer"><form onSubmit={submit} className="panel animate-modal w-full max-w-md rounded-lg p-5"><h2 id="confirm-transfer" className="text-lg font-bold">Confirm internal transfer</h2><p className="mt-3 text-sm muted">{amount} USDT from {source} to {destination}. No external payment is made.</p><div className="mt-5 flex gap-3"><button type="button" disabled={submitting} onClick={() => setConfirm(false)} className="h-11 flex-1 rounded border border-[var(--border)]">Back</button><button disabled={submitting} className="h-11 flex-1 rounded bg-[var(--accent)] font-semibold text-[#0b0e11]">{submitting ? "Submitting…" : "Confirm"}</button></div></form></div>}
  </main>;
}
