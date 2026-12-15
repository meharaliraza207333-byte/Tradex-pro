"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  ArrowDownToLine, ArrowLeftRight, ArrowUpFromLine, Eye, EyeOff,
  LoaderCircle, RefreshCw, WalletCards, X,
} from "lucide-react";
import { ApiError, apiRequest } from "@/lib/api-client";
import { PageHeader } from "@/components/shared/PageHeader";

type WalletType = "FUNDING" | "TRADING" | "INVESTMENT" | "EARNINGS" | "COMMISSION";
type Wallet = {
  id: string;
  type: WalletType;
  assetCode: string;
  status: string;
  available: string;
  locked: string;
  total: string;
};
type WalletSummary = {
  wallets: Wallet[];
  totals: { available: string; locked: string; total: string; assetCode: string };
  transferEnabled: boolean;
};
type WalletEntry = {
  id: string;
  reference: string;
  type: string;
  status: string;
  entryType: "DEBIT" | "CREDIT";
  amount: string;
  assetCode: string;
  bucket: "AVAILABLE" | "LOCKED";
  createdAt: string;
};

const walletTypes: WalletType[] = ["FUNDING", "TRADING", "INVESTMENT", "EARNINGS", "COMMISSION"];
const activityFilters = ["All activity", "Transfers", "Locks", "Reversals"] as const;
type ActivityFilter = (typeof activityFilters)[number];

function displayAmount(value: string) {
  const [integer = "0", fraction] = value.split(".");
  const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const exactFraction = fraction?.replace(/0+$/, "");
  return `${grouped}${exactFraction ? `.${exactFraction}` : ""}`;
}

function friendlyError(error: unknown) {
  if (error instanceof ApiError) return error.message;
  return "Wallet data could not be loaded. Please try again.";
}

export default function WalletsPage() {
  const [visible, setVisible] = useState(true);
  const [selected, setSelected] = useState<WalletType>("FUNDING");
  const [filter, setFilter] = useState<ActivityFilter>("All activity");
  const [summary, setSummary] = useState<WalletSummary | null>(null);
  const [entries, setEntries] = useState<WalletEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [entryLoading, setEntryLoading] = useState(false);
  const [error, setError] = useState("");
  const [modal, setModal] = useState(false);
  const [destination, setDestination] = useState<WalletType>("TRADING");
  const [amount, setAmount] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const [selectedEntry, setSelectedEntry] = useState<WalletEntry | null>(null);

  const loadWallets = useCallback(async () => {
    setError("");
    const response = await apiRequest<WalletSummary>("/api/v1/wallets");
    setSummary(response.data);
  }, []);

  const loadEntries = useCallback(async (walletType: WalletType) => {
    setEntryLoading(true);
    try {
      const response = await apiRequest<WalletEntry[]>(`/api/v1/wallets/${walletType}/transactions?limit=100`);
      setEntries(response.data);
    } finally {
      setEntryLoading(false);
    }
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      await Promise.all([loadWallets(), loadEntries(selected)]);
    } catch (loadError) {
      setError(friendlyError(loadError));
    } finally {
      setLoading(false);
    }
  }, [loadEntries, loadWallets, selected]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      apiRequest<WalletSummary>("/api/v1/wallets"),
      apiRequest<WalletEntry[]>(`/api/v1/wallets/${selected}/transactions?limit=100`),
    ]).then(([walletResponse, entryResponse]) => {
      if (cancelled) return;
      setSummary(walletResponse.data);
      setEntries(entryResponse.data);
      setError("");
    }).catch((loadError: unknown) => {
      if (!cancelled) setError(friendlyError(loadError));
    }).finally(() => {
      if (!cancelled) {
        setLoading(false);
        setEntryLoading(false);
      }
    });
    return () => { cancelled = true; };
  }, [selected]);

  const activeWallet = summary?.wallets.find((wallet) => wallet.type === selected);
  const filteredEntries = useMemo(() => entries.filter((entry) => {
    if (filter === "Transfers") return entry.type === "INTERNAL_WALLET_TRANSFER";
    if (filter === "Locks") return entry.type === "FUNDS_LOCK" || entry.type === "FUNDS_RELEASE";
    if (filter === "Reversals") return entry.type === "REVERSAL" || entry.status === "REVERSED";
    return true;
  }).filter((entry) => {
    const matchesStatus = statusFilter === "ALL" || entry.status === statusFilter;
    const query = search.trim().toLowerCase();
    const matchesSearch = !query || [entry.reference, entry.type, entry.status, entry.entryType].some((value) => value.toLowerCase().includes(query));
    return matchesStatus && matchesSearch;
  }), [entries, filter, search, statusFilter]);
  const pageSize = 10;
  const pageCount = Math.max(1, Math.ceil(filteredEntries.length / pageSize));
  const pageEntries = filteredEntries.slice((page - 1) * pageSize, page * pageSize);

  async function submitTransfer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!amount || !summary) return;
    setSubmitting(true);
    setError("");
    setNotice("");
    try {
      const result = await apiRequest<{ transactionReference: string }>("/api/v1/wallets/internal-transfer", {
        method: "POST",
        body: JSON.stringify({
          sourceWalletType: selected,
          destinationWalletType: destination,
          amount,
          idempotencyKey: crypto.randomUUID(),
        }),
      });
      setNotice(`Internal ledger transfer recorded: ${result.data.transactionReference}`);
      setAmount("");
      setModal(false);
      await Promise.all([loadWallets(), loadEntries(selected)]);
    } catch (submitError) {
      setError(friendlyError(submitError));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-[1500px] min-w-0 p-4 sm:p-6">
      <PageHeader
        title="Wallets"
        description="Balances and activity loaded from your authenticated TradeX Pro ledger."
        action={<span className="rounded border border-[var(--border)] px-3 py-1.5 text-xs font-bold muted">ACCOUNT DATA · USDT</span>}
      />

      {error && <div role="alert" className="mb-4 rounded border border-[var(--negative)]/40 bg-[var(--negative)]/10 p-3 text-sm text-[var(--negative)]">{error} <Link href="/login" className="ml-1 underline">Sign in</Link></div>}
      {notice && <div role="status" className="mb-4 rounded border border-[var(--positive)]/40 bg-[var(--positive)]/10 p-3 text-sm text-[var(--positive)]">{notice}</div>}

      <section className="panel mb-4 flex flex-wrap items-center justify-between gap-4 rounded-lg p-5">
        <div>
          <p className="text-xs muted">Total wallet balance <span className="ml-1 text-[10px]">· LEDGER</span></p>
          <div className="mt-1 flex items-center gap-3">
            <b className="text-3xl tabular-nums">{loading ? "Loading…" : visible && summary ? `${displayAmount(summary.totals.total)} USDT` : "••••••••"}</b>
            <button type="button" aria-label={visible ? "Hide balances" : "Show balances"} onClick={() => setVisible((value) => !value)} className="grid size-8 place-items-center rounded muted hover:bg-[var(--elevated)]">
              {visible ? <Eye size={18} /> : <EyeOff size={18} />}
            </button>
            <button type="button" aria-label="Refresh wallet data" onClick={() => void refresh()} disabled={loading} className="grid size-8 place-items-center rounded muted hover:bg-[var(--elevated)] disabled:opacity-50">
              <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
            </button>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-3 text-right text-xs sm:gap-6">
          <div><span className="block muted">Available</span><b className="mt-1 block positive tabular-nums">{loading ? "—" : visible && summary ? `${displayAmount(summary.totals.available)} USDT` : "••••"}</b></div>
          <div><span className="block muted">Locked</span><b className="mt-1 block tabular-nums">{loading ? "—" : visible && summary ? `${displayAmount(summary.totals.locked)} USDT` : "••••"}</b></div>
          <div><span className="block muted">Asset</span><b className="mt-1 block">USDT</b></div>
        </div>
      </section>

      {loading && !summary ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5" aria-label="Loading wallets">
          {walletTypes.map((type) => <div key={type} className="panel h-36 animate-pulse rounded-lg p-4"><div className="h-3 w-24 rounded bg-[var(--elevated)]" /><div className="mt-8 h-5 w-32 rounded bg-[var(--elevated)]" /></div>)}
        </div>
      ) : summary && (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {walletTypes.map((type) => {
            const wallet = summary.wallets.find((item) => item.type === type);
            const isSelected = selected === type;
            return (
              <button key={type} type="button" aria-pressed={isSelected} onClick={() => { setEntryLoading(true); setSelected(type); setDestination(walletTypes.find((candidate) => candidate !== type) ?? "FUNDING"); }} className={`panel interactive-card rounded-lg p-4 text-left ${isSelected ? "border-[var(--accent)]" : ""}`}>
                <div className="flex items-center justify-between">
                  <span className="grid size-9 place-items-center rounded bg-[#f0b90b18] accent"><WalletCards size={17} /></span>
                  <span className="text-right"><span className="block text-[10px] font-bold muted">USDT</span><span className={`mt-1 block text-[9px] font-semibold ${wallet?.status === "ACTIVE" ? "positive" : "negative"}`}>{wallet?.status ?? "UNAVAILABLE"}</span></span>
                </div>
                <p className="mt-4 text-xs muted">{type.charAt(0) + type.slice(1).toLowerCase()} Wallet</p>
                <p className="mt-1 text-xl font-bold tabular-nums">{visible && wallet ? displayAmount(wallet.total) : "••••••"}</p>
                <div className="mt-3 flex justify-between border-t border-[var(--border)] pt-3 text-[10px]">
                  <span className="muted">Available<b className="mt-1 block text-xs text-[var(--foreground)]">{visible && wallet ? displayAmount(wallet.available) : "••••"}</b></span>
                  <span className="text-right muted">Locked<b className="mt-1 block text-xs text-[var(--foreground)]">{visible && wallet ? displayAmount(wallet.locked) : "••••"}</b></span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      <div className="mt-4 grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_290px]">
        <section className="panel min-w-0 rounded-lg p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><h2 className="font-semibold">{selected.charAt(0) + selected.slice(1).toLowerCase()} Wallet</h2><p className="mt-1 text-xs muted">{activeWallet ? `Wallet ${activeWallet.id.slice(0, 8)} · ${activeWallet.status}` : "Waiting for wallet data"}</p></div>
            <div className="flex gap-2">
              <Link href={`/dashboard/wallet/${selected}`} className="flex items-center rounded border border-[var(--border)] px-2.5 py-2 text-xs font-semibold muted transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]">Details</Link>
              <button type="button" disabled title="Deposit processing is not configured" className="flex cursor-not-allowed items-center gap-1.5 rounded border border-[var(--border)] px-2.5 py-2 text-xs font-semibold muted opacity-50"><ArrowDownToLine size={15} />Deposit</button>
              <button type="button" disabled title="Withdrawal processing is not configured" className="flex cursor-not-allowed items-center gap-1.5 rounded border border-[var(--border)] px-2.5 py-2 text-xs font-semibold muted opacity-50"><ArrowUpFromLine size={15} />Withdraw</button>
              <button type="button" disabled={!summary?.transferEnabled || !activeWallet || activeWallet.status !== "ACTIVE"} title={summary?.transferEnabled ? "Internal transfer" : "Disabled until wallet database integration is verified"} onClick={() => { setError(""); setModal(true); }} className="flex items-center gap-1.5 rounded border border-[var(--border)] px-2.5 py-2 text-xs font-semibold muted transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-50"><ArrowLeftRight size={15} />Transfer</button>
            </div>
          </div>

          <div className="mt-6 overflow-x-auto border-b border-[var(--border)]">
            <div className="flex min-w-max gap-5">
              {activityFilters.map((item) => (
                <button key={item} type="button" aria-pressed={filter === item} onClick={() => setFilter(item)} className={`pb-3 text-xs font-semibold ${filter === item ? "border-b-2 border-[var(--accent)] accent" : "muted"}`}>{item}</button>
              ))}
            </div>
          </div>

          <div className="mt-4 grid gap-2 sm:grid-cols-[minmax(180px,1fr)_180px]">
            <input aria-label="Search wallet transactions" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search reference or type" className="h-10 rounded border border-[var(--border)] bg-[var(--background)] px-3 text-sm" />
            <select aria-label="Filter transaction status" value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(1); }} className="h-10 rounded border border-[var(--border)] bg-[var(--background)] px-3 text-sm">
              <option value="ALL">All statuses</option><option value="POSTED">Posted</option><option value="REVERSED">Reversed</option>
            </select>
          </div>
          <div className="mt-2 min-w-0 overflow-x-auto">
            <table className="w-full min-w-[620px] text-left text-sm">
              <thead className="text-xs muted"><tr><th className="py-3">Reference</th><th>Activity</th><th>Bucket</th><th>Amount</th><th>Status / Date</th></tr></thead>
              <tbody>
                {entryLoading ? <tr><td colSpan={5} className="py-8 text-center text-xs muted"><LoaderCircle size={16} className="mx-auto animate-spin" /></td></tr>
                  : pageEntries.map((entry) => (
                    <tr key={entry.id} tabIndex={0} role="button" onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setSelectedEntry(entry); } }} onClick={() => setSelectedEntry(entry)} className="cursor-pointer border-t border-[var(--border)] hover:bg-[var(--elevated)] focus-visible:outline">
                      <td className="py-3 font-semibold">{entry.reference}</td><td>{entry.type.replaceAll("_", " ")}</td><td className="muted">{entry.bucket.toLowerCase()}</td>
                      <td className={`${entry.entryType === "CREDIT" ? "positive" : ""} font-semibold tabular-nums`}>{entry.entryType === "CREDIT" ? "+" : "−"}{displayAmount(entry.amount)} {entry.assetCode}</td>
                      <td className="muted">{entry.status} · {new Date(entry.createdAt).toLocaleDateString()}</td>
                    </tr>
                  ))}
                {!entryLoading && pageEntries.length === 0 && <tr><td colSpan={5} className="py-8 text-center text-xs muted">{entries.length ? "No transactions match these filters." : "No ledger activity for this wallet."}</td></tr>}
              </tbody>
            </table>
          </div>
          {!entryLoading && filteredEntries.length > 0 && <div className="mt-3 flex items-center justify-between text-xs muted"><span>{filteredEntries.length} result{filteredEntries.length === 1 ? "" : "s"} · latest 100 from server</span><div className="flex items-center gap-2"><button type="button" disabled={page <= 1} onClick={() => setPage((value) => value - 1)} className="rounded border border-[var(--border)] px-3 py-2 disabled:opacity-40">Previous</button><span>{page} / {pageCount}</span><button type="button" disabled={page >= pageCount} onClick={() => setPage((value) => value + 1)} className="rounded border border-[var(--border)] px-3 py-2 disabled:opacity-40">Next</button></div></div>}
        </section>

        <aside className="panel rounded-lg p-5">
          <h2 className="font-semibold">Wallet controls</h2>
          <p className="mt-2 text-xs leading-5 muted">Balances come from the authenticated backend ledger. Transfers stay disabled until the wallet database integration suite has been verified.</p>
          <div className="mt-4 space-y-3 border-t border-[var(--border)] pt-4 text-xs">
            <p className="flex justify-between gap-3"><span className="muted">Selected wallet</span><b>{selected}</b></p>
            <p className="flex justify-between gap-3"><span className="muted">Asset</span><b>USDT</b></p>
            <p className="flex justify-between gap-3"><span className="muted">On-chain deposits</span><b className="text-[var(--negative)]">Disabled</b></p>
            <p className="flex justify-between gap-3"><span className="muted">On-chain withdrawals</span><b className="text-[var(--negative)]">Disabled</b></p>
          </div>
        </aside>
      </div>

      {modal && <div className="fixed inset-0 z-[60] grid place-items-center bg-black/70 p-4" role="dialog" aria-modal="true" aria-labelledby="wallet-transfer-title" onClick={() => !submitting && setModal(false)}>
        <form className="panel animate-modal w-full max-w-md rounded-lg p-5" onSubmit={submitTransfer} onClick={(event) => event.stopPropagation()}>
          <div className="flex items-center justify-between"><h2 id="wallet-transfer-title" className="font-bold">Internal wallet transfer</h2><button type="button" aria-label="Close transfer form" disabled={submitting} onClick={() => setModal(false)} className="grid size-8 place-items-center rounded muted hover:bg-[var(--elevated)]"><X size={18} /></button></div>
          <p className="mt-2 text-xs muted">The server validates ownership, enabled routes and balance, then posts a balanced ledger transaction.</p>
          <label className="mt-5 block text-xs muted">From<input readOnly value={`${selected} · ${activeWallet ? displayAmount(activeWallet.available) : "0"} USDT available`} className="mt-2 h-11 w-full rounded border border-[var(--border)] bg-[var(--background)] px-3 text-sm text-[var(--foreground)]" /></label>
          <label className="mt-4 block text-xs muted">To<select value={destination} onChange={(event) => setDestination(event.target.value as WalletType)} className="mt-2 h-11 w-full rounded border border-[var(--border)] bg-[var(--background)] px-3 text-sm text-[var(--foreground)]">{walletTypes.filter((type) => type !== selected).map((type) => <option key={type} value={type}>{type}</option>)}</select></label>
          <label className="mt-4 block text-xs muted">Amount (USDT)<input required inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="0.00" className="mt-2 h-11 w-full rounded border border-[var(--border)] bg-[var(--background)] px-3 text-sm text-[var(--foreground)]" /></label>
          <p className="mt-3 text-[11px] muted">An internal ledger transfer only. No blockchain transaction occurs.</p>
          <button disabled={submitting || !amount || !activeWallet || activeWallet.status !== "ACTIVE"} className="mt-5 h-11 w-full rounded bg-[var(--accent)] text-sm font-bold text-[#0b0e11] disabled:opacity-60">{submitting ? "Posting securely…" : "Confirm internal transfer"}</button>
        </form>
      </div>}
      {selectedEntry && <div className="fixed inset-0 z-[60] grid place-items-center bg-black/70 p-4" role="dialog" aria-modal="true" aria-labelledby="transaction-title" onClick={() => setSelectedEntry(null)}><section className="panel animate-modal w-full max-w-lg rounded-lg p-5" onClick={(event) => event.stopPropagation()}><div className="flex items-center justify-between"><h2 id="transaction-title" className="font-bold">Ledger transaction</h2><button type="button" onClick={() => setSelectedEntry(null)} aria-label="Close transaction details" className="grid size-8 place-items-center rounded muted hover:bg-[var(--elevated)]"><X size={18} /></button></div><dl className="mt-4 grid grid-cols-[120px_1fr] gap-x-3 gap-y-3 text-sm"><dt className="muted">Reference</dt><dd className="break-all font-mono">{selectedEntry.reference}</dd><dt className="muted">Type</dt><dd>{selectedEntry.type.replaceAll("_", " ")}</dd><dt className="muted">Status</dt><dd>{selectedEntry.status}</dd><dt className="muted">Direction</dt><dd>{selectedEntry.entryType}</dd><dt className="muted">Amount</dt><dd>{selectedEntry.amount} {selectedEntry.assetCode}</dd><dt className="muted">Bucket</dt><dd>{selectedEntry.bucket}</dd><dt className="muted">Created</dt><dd>{new Date(selectedEntry.createdAt).toLocaleString()}</dd></dl><p className="mt-4 text-xs muted">Details are loaded from your authenticated ledger history.</p></section></div>}
    </div>
  );
}
