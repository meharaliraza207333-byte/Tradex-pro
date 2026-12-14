"use client";

import { useMemo, useState } from "react";
import {
  ArrowDownToLine, ArrowLeftRight, ArrowUpFromLine, Eye, EyeOff,
  WalletCards, X,
} from "lucide-react";
import { demoWallets, transactions } from "@/data/mock";
import { PageHeader } from "@/components/shared/PageHeader";

const walletActions = [
  { label: "Deposit", icon: ArrowDownToLine },
  { label: "Withdraw", icon: ArrowUpFromLine },
  { label: "Transfer", icon: ArrowLeftRight },
];

export default function WalletsPage() {
  const [visible, setVisible] = useState(true);
  const [selected, setSelected] = useState(`${demoWallets[0].name} Wallet`);
  const [filter, setFilter] = useState("All activity");
  const [modal, setModal] = useState<string | null>(null);
  const rows = useMemo(() => filter === "All activity"
    ? transactions
    : transactions.filter((row) => row.type === filter), [filter]);

  return (
    <div className="mx-auto max-w-[1500px] min-w-0 p-4 sm:p-6">
      <PageHeader
        title="Wallets"
        description="Manage sample balances across your five demo wallets."
        action={<span className="rounded border border-[#f0b90b44] bg-[#f0b90b12] px-3 py-1.5 text-xs font-bold accent">DEMO MODE</span>}
      />

      <section className="panel mb-4 flex flex-wrap items-center justify-between gap-4 rounded-lg p-5">
        <div>
          <p className="text-xs muted">Total wallet balance <span className="accent">· DEMO</span></p>
          <div className="mt-1 flex items-center gap-3">
            <b className="text-3xl">{visible ? "$40,438.76" : "••••••••"}</b>
            <button type="button" aria-label={visible ? "Hide balances" : "Show balances"} onClick={() => setVisible((value) => !value)} className="grid size-8 place-items-center rounded muted hover:bg-[var(--elevated)]">
              {visible ? <Eye size={18} /> : <EyeOff size={18} />}
            </button>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-3 text-right text-xs sm:gap-6">
          <div><span className="block muted">Available</span><b className="mt-1 block positive">{visible ? "$35,838.76" : "••••"}</b></div>
          <div><span className="block muted">Locked</span><b className="mt-1 block">{visible ? "$4,600.00" : "••••"}</b></div>
          <div><span className="block muted">Asset</span><b className="mt-1 block">USDT</b></div>
        </div>
      </section>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {demoWallets.map((wallet) => {
          const walletName = `${wallet.name} Wallet`;
          const isSelected = selected === walletName;
          return (
            <button key={wallet.name} type="button" aria-pressed={isSelected} onClick={() => setSelected(walletName)} className={`panel interactive-card rounded-lg p-4 text-left ${isSelected ? "border-[var(--accent)]" : ""}`}>
              <div className="flex items-center justify-between">
                <span className="grid size-9 place-items-center rounded bg-[#f0b90b18] accent"><WalletCards size={17} /></span>
                <span className="text-[10px] font-bold muted">USDT</span>
              </div>
              <p className="mt-4 text-xs muted">{walletName}</p>
              <p className="mt-1 text-xl font-bold">{visible ? wallet.total : "••••••"}</p>
              <div className="mt-3 flex justify-between border-t border-[var(--border)] pt-3 text-[10px]">
                <span className="muted">Available<b className="mt-1 block text-xs text-[var(--foreground)]">{visible ? wallet.available : "••••"}</b></span>
                <span className="text-right muted">Locked<b className="mt-1 block text-xs text-[var(--foreground)]">{visible ? wallet.locked : "••••"}</b></span>
              </div>
            </button>
          );
        })}
      </div>

      <div className="mt-4 grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_290px]">
        <section className="panel min-w-0 rounded-lg p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><h2 className="font-semibold">{selected}</h2><p className="mt-1 text-xs muted">Selected wallet · demo actions only</p></div>
            <div className="flex gap-2">
              {walletActions.map(({ label, icon: Icon }) => (
                <button key={label} type="button" onClick={() => setModal(`${label} preview`)} className="flex items-center gap-1.5 rounded border border-[var(--border)] px-2.5 py-2 text-xs font-semibold muted transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]">
                  <Icon size={15} />{label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-6 overflow-x-auto border-b border-[var(--border)]">
            <div className="flex min-w-max gap-5">
              {["All activity", "Deposit", "Withdrawal", "Trade"].map((item) => (
                <button key={item} type="button" aria-pressed={filter === item} onClick={() => setFilter(item)} className={`pb-3 text-xs font-semibold ${filter === item ? "border-b-2 border-[var(--accent)] accent" : "muted"}`}>{item}</button>
              ))}
            </div>
          </div>

          <div className="mt-2 min-w-0 overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-sm">
              <thead className="text-xs muted"><tr><th className="py-3">Transaction</th><th>Type</th><th>Asset</th><th>Amount</th><th>Date</th></tr></thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="border-t border-[var(--border)]">
                    <td className="py-3 font-semibold">{row.id}</td><td>{row.type}</td><td>{row.asset}</td>
                    <td className={row.amount.startsWith("+") ? "positive font-semibold" : "font-semibold"}>{row.amount}</td><td className="muted">{row.date}</td>
                  </tr>
                ))}
                {rows.length === 0 && <tr><td colSpan={5} className="py-8 text-center text-xs muted">No demo activity matches this filter.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>

        <aside className="panel rounded-lg p-5">
          <h2 className="font-semibold">Portfolio allocation <span className="text-[10px] font-normal muted">· DEMO</span></h2>
          <div className="mt-5 flex h-3 overflow-hidden rounded bg-[var(--elevated)]">
            <span className="w-[46%] bg-[var(--accent)]" /><span className="w-[17%] bg-[var(--positive)]" /><span className="w-[30%] bg-[#8b5cf6]" /><span className="w-[7%] bg-[#38bdf8]" />
          </div>
          <div className="mt-5 space-y-3 text-xs">
            {[["Funding", "45.5%", "bg-[var(--accent)]"], ["Trading", "16.9%", "bg-[var(--positive)]"], ["Investment", "30.4%", "bg-[#8b5cf6]"], ["Other", "7.2%", "bg-[#38bdf8]"]].map(([name, percent, color]) => (
              <p className="flex items-center justify-between" key={name}><span className="flex items-center gap-2 muted"><i className={`size-2 rounded-full ${color}`} />{name}</span><b>{percent}</b></p>
            ))}
          </div>
        </aside>
      </div>

      {modal && <div className="fixed inset-0 z-[60] grid place-items-center bg-black/70 p-4" role="dialog" aria-modal="true" aria-labelledby="wallet-preview-title" onClick={() => setModal(null)}>
        <div className="panel animate-modal w-full max-w-sm rounded-lg p-5" onClick={(event) => event.stopPropagation()}>
          <div className="flex items-center justify-between"><h2 id="wallet-preview-title" className="font-bold">{modal}</h2><button type="button" aria-label="Close preview" onClick={() => setModal(null)} className="grid size-8 place-items-center rounded muted hover:bg-[var(--elevated)]"><X size={18} /></button></div>
          <div className="mt-4 rounded bg-[var(--surface)] p-4 text-sm"><p className="muted">{selected}</p><p className="mt-2 text-xs leading-5 muted">Frontend-only demo preview. No deposit, withdrawal, transfer, or balance change will be processed.</p></div>
          <button type="button" onClick={() => setModal(null)} className="mt-4 h-10 w-full rounded bg-[var(--accent)] text-sm font-bold text-[#0b0e11]">Close preview</button>
        </div>
      </div>}
    </div>
  );
}
