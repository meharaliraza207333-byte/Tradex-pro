"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ArrowDownToLine, ArrowLeftRight, ArrowUpFromLine, BadgeCheck, BellRing,
  Eye, EyeOff, LineChart, Plus, ShieldCheck, Sparkles, Star, TrendingUp,
  WalletCards,
} from "lucide-react";
import { demoMarkets, demoMarketStats, demoWallets, transactions } from "@/data/mock";
import { Sparkline } from "@/components/shared/Sparkline";
import { TransactionTable } from "@/components/shared/TransactionTable";
import { Toast } from "@/components/shared/Toast";
import { useAuth } from "@/components/auth/AuthProvider";

const actions = [
  { label: "Deposit", href: "/deposit", icon: ArrowDownToLine },
  { label: "Withdraw", href: "/withdraw", icon: ArrowUpFromLine },
  { label: "Transfer", href: "/transfer", icon: ArrowLeftRight },
  { label: "Trade", href: "/trade", icon: TrendingUp },
  { label: "Invest", href: "/investment", icon: LineChart },
  { label: "Referral", href: "/referral", icon: Plus },
];

export default function DashboardPage() {
  const { profile } = useAuth();
  const [visible, setVisible] = useState(true);
  const [favorites, setFavorites] = useState<string[]>(["BTC", "ETH", "BNB"]);
  const [toast, setToast] = useState("");

  function toggleFavorite(symbol: string) {
    const wasFavorite = favorites.includes(symbol);
    setFavorites((current) => current.includes(symbol)
      ? current.filter((item) => item !== symbol)
      : [...current, symbol]);
    setToast(`${symbol} ${wasFavorite ? "removed from" : "added to"} demo favorites`);
  }

  return (
    <div className="mx-auto max-w-[1500px] p-4 sm:p-6">
      <div className="mb-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="mb-2 flex items-center gap-2 text-xs font-semibold accent"><Sparkles size={14} /> DEMO ENVIRONMENT</div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Welcome back, {profile?.fullName.split(/\s+/)[0] ?? "John"}</h1>
          <p className="mt-1 text-sm muted">Your account overview and market snapshot.</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="hidden text-right sm:block"><p className="text-xs muted">Account UID · DEMO</p><p className="text-sm font-semibold">{profile?.uid ?? "DEMO-TX-48291-007"}</p></div>
          <span className="rounded border border-[#f0b90b44] bg-[#f0b90b12] px-3 py-1.5 text-xs font-bold accent">DEMO MODE</span>
          <span title="Verification shown for demo only" className="flex items-center gap-1 rounded border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-semibold muted"><BadgeCheck size={14} className="accent" /> Demo verified</span>
        </div>
      </div>

      <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_300px]">
        <section className="panel rounded-lg p-5 sm:p-6">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-sm muted">Estimated total balance <span className="ml-1 text-[10px] accent">DEMO · USDT</span></p>
              <div className="mt-2 flex items-center gap-3">
                <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">{visible ? "$40,438.76" : "••••••••"}</h2>
                <button aria-label={visible ? "Hide balances" : "Show balances"} onClick={() => setVisible((value) => !value)} className="grid size-9 place-items-center rounded text-[var(--muted)] hover:bg-[var(--elevated)] hover:text-[var(--foreground)]">
                  {visible ? <Eye size={18} /> : <EyeOff size={18} />}
                </button>
              </div>
              <p className="mt-2 text-xs"><span className="positive">↗ 4.28%</span><span className="ml-2 muted">sample daily performance</span></p>
            </div>
            <WalletCards className="accent" size={23} />
          </div>
          <div className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-5">
            {demoWallets.map((wallet) => (
              <Link key={wallet.name} href="/wallets" className="interactive-card rounded border border-[var(--border)] bg-[var(--surface)] p-3">
                <p className="text-xs muted">{wallet.name} wallet</p>
                <p className="mt-2 truncate text-sm font-bold">{visible ? wallet.total : "••••••"}</p>
                <p className="mt-1 text-[10px] muted">Demo balance</p>
              </Link>
            ))}
          </div>
        </section>

        <section className="panel rounded-lg p-5">
          <p className="text-sm font-semibold">Quick actions</p>
          <div className="mt-4 grid grid-cols-3 gap-2">
            {actions.map(({ label, href, icon: Icon }) => (
              <Link href={href} key={label} className="group flex min-h-[72px] flex-col items-center justify-center rounded border border-[var(--border)] bg-[var(--surface)] text-xs font-semibold muted transition hover:border-[#f0b90b66] hover:text-[var(--accent)]">
                <Icon size={18} className="mb-2 transition-transform group-hover:scale-110" />{label}
              </Link>
            ))}
          </div>
        </section>
      </div>

      <div className="mt-3 grid gap-3 xl:grid-cols-[minmax(0,1fr)_300px]">
        <section className="panel overflow-hidden rounded-lg">
          <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-4">
            <div><h2 className="font-semibold">Market overview</h2><p className="mt-1 text-xs muted">Top demo assets · 24h snapshot</p></div>
            <Link href="/markets" className="text-xs font-semibold accent">View market</Link>
          </div>
          <div className="hidden grid-cols-[minmax(170px,1fr)_130px_100px_110px_32px] gap-3 px-5 py-2 text-[10px] uppercase tracking-wide muted sm:grid">
            <span>Asset</span><span className="text-right">Last price</span><span className="text-right">24h change</span><span className="text-right">Trend</span><span />
          </div>
          <div className="divide-y divide-[var(--border)]">
            {["BTC", "ETH", "BNB", "SOL", "XRP"].map((symbol, index) => {
              const asset = demoMarkets.find((item) => item.symbol === symbol);
              if (!asset) return null;
              const favorite = favorites.includes(symbol);
              return (
                <div key={asset.symbol} className="grid grid-cols-[minmax(125px,1fr)_auto_32px] items-center gap-2 px-4 py-3 transition-colors hover:bg-[var(--surface)] sm:grid-cols-[minmax(170px,1fr)_130px_100px_110px_32px] sm:gap-3 sm:px-5">
                  <Link href={`/trade?symbol=${asset.symbol}`} className="flex min-w-0 items-center gap-3">
                    <span className="grid size-8 shrink-0 place-items-center rounded-full bg-[var(--elevated)] text-xs font-bold accent">{asset.symbol[0]}</span>
                    <span className="min-w-0"><span className="block truncate text-sm font-semibold">{asset.symbol}<small className="ml-1 font-normal muted">/USDT</small></span><span className="block truncate text-xs muted">{asset.name}</span></span>
                  </Link>
                  <span className="text-right text-sm font-semibold">{asset.price}</span>
                  <span className={`text-right text-xs font-semibold ${asset.change >= 0 ? "positive" : "negative"}`}>{asset.change >= 0 ? "+" : ""}{asset.change}%</span>
                  <span className="hidden justify-end sm:flex"><Sparkline seed={index + 2} positive={asset.change >= 0} /></span>
                  <button type="button" aria-label={`${favorite ? "Remove" : "Add"} ${asset.name} favorite`} aria-pressed={favorite} onClick={() => toggleFavorite(symbol)} className="grid size-8 place-items-center rounded hover:bg-[var(--elevated)]">
                    <Star size={15} fill={favorite ? "currentColor" : "none"} className={favorite ? "accent" : "muted"} />
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        <section className="panel rounded-lg p-5">
          <div className="flex items-center gap-2"><BellRing size={16} className="accent" /><h2 className="font-semibold">Announcements</h2></div>
          <div className="mt-5 space-y-5 text-sm">
            <div className="border-l-2 border-[var(--accent)] pl-3"><p className="text-[10px] font-bold accent">PLATFORM UPDATE</p><p className="mt-1">Market analytics are now available.</p><p className="mt-1 text-xs muted">2 hours ago</p></div>
            <div className="border-l-2 border-[var(--positive)] pl-3"><p className="text-[10px] font-bold positive">DEMO NOTICE</p><p className="mt-1">Balances and trades are sample data only.</p><p className="mt-1 text-xs muted">Today</p></div>
          </div>
          <div className="mt-5 border-t border-[var(--border)] pt-4">
            <h3 className="text-xs font-semibold muted">ACCOUNT ACTIVITY</h3>
            <p className="mt-3 flex items-start gap-2 text-xs"><ShieldCheck size={14} className="mt-0.5 shrink-0 accent" /><span>Demo session active<span className="mt-1 block muted">This device · Just now</span></span></p>
            <p className="mt-3 flex items-start gap-2 text-xs"><WalletCards size={14} className="mt-0.5 shrink-0 muted" /><span>Sample portfolio refreshed<span className="mt-1 block muted">Today · 09:00</span></span></p>
          </div>
        </section>
      </div>

      <section className="panel mt-3 overflow-hidden rounded-lg">
        <div className="grid divide-y divide-[var(--border)] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          {demoMarketStats.map((stat) => (
            <div key={stat.label} className="flex items-center justify-between px-5 py-4">
              <div><p className="text-xs muted">{stat.label}</p><p className="mt-1 text-lg font-bold">{stat.value}</p></div>
              <span className={`text-xs font-semibold ${stat.positive ? "positive" : "muted"}`}>{stat.change}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="panel mt-3 rounded-lg px-4 sm:px-5">
        <div className="flex items-center justify-between border-b border-[var(--border)] py-4">
          <h2 className="font-semibold">Recent activity <span className="ml-1 text-[10px] font-normal muted">DEMO</span></h2>
          <Link href="/transactions" className="text-xs font-semibold accent">View all</Link>
        </div>
        <TransactionTable rows={transactions} />
      </section>
      <Toast message={toast} onClose={() => setToast("")} />
    </div>
  );
}
