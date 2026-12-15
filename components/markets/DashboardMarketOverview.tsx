"use client";

import Link from "next/link";
import { useState } from "react";
import { Star } from "lucide-react";
import { useLiveMarkets } from "@/components/markets/use-live-markets";
import { Toast } from "@/components/shared/Toast";

export function DashboardMarketOverview() {
  const { markets, health, error } = useLiveMarkets();
  const [favorites, setFavorites] = useState<string[]>(["BTC", "ETH", "BNB"]);
  const [toast, setToast] = useState("");
  return <section className="panel overflow-hidden rounded-lg">
    <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-4"><div><h2 className="font-semibold">Market overview</h2><p className="mt-1 text-xs muted">Binance Spot · live 24h rolling data</p></div><div className="flex items-center gap-3"><span className={`text-[10px] font-bold ${health === "LIVE" ? "positive" : "negative"}`}>{health === "LIVE" ? "LIVE" : health === "CONNECTING" ? "CONNECTING" : "DATA UNAVAILABLE"}</span><Link href="/markets" className="text-xs font-semibold accent">View market</Link></div></div>
    {health === "DATA_UNAVAILABLE" && <p role="status" className="border-b border-[var(--negative)]/30 px-4 py-2 text-xs negative">{error || "Live market provider is unavailable."}</p>}
    <div className="hidden grid-cols-[minmax(170px,1fr)_130px_100px_32px] gap-3 px-5 py-2 text-[10px] uppercase tracking-wide muted sm:grid"><span>Asset</span><span className="text-right">Live price</span><span className="text-right">24h change</span><span /></div>
    <div className="divide-y divide-[var(--border)]">{markets.map((market) => {
      const favorite = favorites.includes(market.baseAsset);
      return <div key={market.symbol} className="grid grid-cols-[minmax(125px,1fr)_auto_32px] items-center gap-2 px-4 py-3 transition-colors hover:bg-[var(--surface)] sm:grid-cols-[minmax(170px,1fr)_130px_100px_32px] sm:gap-3 sm:px-5"><Link href={`/trade?symbol=${market.baseAsset}`} className="flex min-w-0 items-center gap-3"><span className="grid size-8 shrink-0 place-items-center rounded-full bg-[var(--elevated)] text-xs font-bold accent">{market.baseAsset[0]}</span><span className="min-w-0"><span className="block truncate text-sm font-semibold">{market.baseAsset}<small className="ml-1 font-normal muted">/USDT</small></span><span className="block truncate text-xs muted">{market.name}<small className={`ml-2 ${market.exchangeStatus === "TRADING" && market.spotTradingAllowed ? "positive" : "negative"}`}>{market.exchangeStatus === "TRADING" && market.spotTradingAllowed ? "SPOT ACTIVE" : `SPOT ${market.exchangeStatus}`}</small></span></span></Link><span className="text-right text-sm font-semibold tabular-nums">{formatPrice(market.price)}</span><span className={`hidden text-right text-xs font-semibold sm:block ${market.priceChangePercent >= 0 ? "positive" : "negative"}`}>{market.priceChangePercent >= 0 ? "+" : ""}{market.priceChangePercent.toFixed(2)}%</span><button type="button" aria-label={`${favorite ? "Remove" : "Add"} ${market.baseAsset} favorite`} aria-pressed={favorite} onClick={() => { setFavorites((current) => favorite ? current.filter((item) => item !== market.baseAsset) : [...current, market.baseAsset]); setToast(`${market.baseAsset} favorite updated`); }} className="grid size-8 place-items-center rounded hover:bg-[var(--elevated)]"><Star size={15} fill={favorite ? "currentColor" : "none"} className={favorite ? "accent" : "muted"} /></button></div>;
    })}</div>
    {!markets.length && <div className="p-6 text-center text-sm muted">{health === "DATA_UNAVAILABLE" ? "No live market data is available." : "Loading Binance market data…"}</div>}
    <Toast message={toast} onClose={() => setToast("")} />
  </section>;
}

function formatPrice(raw: string) {
  const value = Number(raw);
  return Number.isFinite(value) ? value.toLocaleString("en-US", { maximumFractionDigits: value < 1 ? 8 : 2 }) : "—";
}
