"use client";

import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Star } from "lucide-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { SearchInput } from "@/components/shared/SearchInput";
import { useLiveMarkets } from "@/components/markets/use-live-markets";

export function MarketsWorkspace() {
  const searchParams = useSearchParams();
  return <MarketsContent initialSearch={searchParams.get("search") ?? ""} />;
}

function MarketsContent({ initialSearch }: { initialSearch: string }) {
  const { markets, health, error, refresh } = useLiveMarkets();
  const [search, setSearch] = useState(initialSearch);
  const [filter, setFilter] = useState("All");
  const [favorites, setFavorites] = useState<string[]>([]);
  const rows = useMemo(() => markets.filter((market) => {
    const matchesSearch = `${market.name} ${market.baseAsset}`.toLowerCase().includes(search.toLowerCase());
    const matchesFilter = filter === "All" || (filter === "Gainers" && market.priceChangePercent > 0)
      || (filter === "Losers" && market.priceChangePercent < 0)
      || (filter === "Favorites" && favorites.includes(market.baseAsset));
    return matchesSearch && matchesFilter;
  }), [markets, search, filter, favorites]);

  return (
    <div className="mx-auto max-w-[1500px] p-4 sm:p-6">
      <PageHeader title="Spot Markets" description="Public Binance Spot market data · 24-hour rolling statistics" action={<MarketStatus status={health} />} />
      <section className="panel overflow-hidden rounded-lg">
        <div className="flex flex-col gap-3 border-b border-[var(--border)] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex w-full gap-1 overflow-x-auto sm:w-auto">
            {["All", "Gainers", "Losers", "Favorites"].map((item) => <button key={item} onClick={() => setFilter(item)} className={`h-9 whitespace-nowrap rounded px-3 text-sm font-medium transition-colors ${filter === item ? "bg-[#f0b90b18] text-[var(--accent)]" : "muted hover:bg-[var(--surface)] hover:text-[var(--foreground)]"}`}>{item}</button>)}
          </div>
          <div className="w-full sm:w-64"><SearchInput value={search} onChange={setSearch} placeholder="Search live markets" /></div>
        </div>
        {health === "DATA_UNAVAILABLE" && <div role="status" className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--negative)]/30 bg-[var(--negative)]/5 px-4 py-3 text-sm"><span className="negative">DATA UNAVAILABLE · {error || "Market provider is disconnected."}</span><button type="button" onClick={() => void refresh()} className="rounded border border-[var(--border)] px-3 py-1.5 text-xs font-semibold hover:border-[var(--accent)]">Retry</button></div>}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[790px] text-left text-sm">
            <thead><tr className="border-b border-[var(--border)] text-xs muted"><th className="w-12 px-4 py-3" /><th className="py-3 pr-4 font-medium">Asset</th><th className="py-3 pr-4 text-right font-medium">Live price (USDT)</th><th className="py-3 pr-4 text-right font-medium">24h change</th><th className="py-3 pr-4 text-right font-medium">24h high / low</th><th className="py-3 pr-4 text-right font-medium">24h quote volume</th></tr></thead>
            <tbody>
              {rows.map((market) => {
                const favorite = favorites.includes(market.baseAsset);
                return <tr key={market.symbol} className="border-b border-[var(--border)] last:border-0 transition-colors hover:bg-[var(--surface)]">
                  <td className="px-4"><button type="button" aria-label={`${favorite ? "Remove" : "Add"} ${market.baseAsset} favorite`} aria-pressed={favorite} onClick={() => setFavorites((current) => favorite ? current.filter((symbol) => symbol !== market.baseAsset) : [...current, market.baseAsset])} className="grid size-8 place-items-center rounded hover:bg-[var(--elevated)]"><Star size={16} fill={favorite ? "currentColor" : "none"} className={favorite ? "accent" : "muted"} /></button></td>
                  <td className="py-3.5 pr-4"><div className="flex items-center gap-3"><div className="grid size-9 place-items-center rounded-full bg-[var(--elevated)] text-xs font-bold accent">{market.baseAsset[0]}</div><div><p className="font-semibold">{market.baseAsset}<span className="ml-1 text-xs font-normal muted">/USDT</span></p><p className="text-xs muted">{market.name}<span className={`ml-2 ${market.exchangeStatus === "TRADING" && market.spotTradingAllowed ? "positive" : "negative"}`}>{market.exchangeStatus === "TRADING" && market.spotTradingAllowed ? "SPOT ACTIVE" : `SPOT ${market.exchangeStatus}`}</span></p></div></div></td>
                  <td className="py-3.5 pr-4 text-right font-semibold tabular-nums">{formatPrice(market.price)}</td>
                  <td className={`py-3.5 pr-4 text-right font-semibold tabular-nums ${market.priceChangePercent >= 0 ? "positive" : "negative"}`}>{market.priceChangePercent >= 0 ? "+" : ""}{market.priceChangePercent.toFixed(2)}%</td>
                  <td className="py-3.5 pr-4 text-right text-xs tabular-nums"><span className="block">{formatPrice(market.highPrice)}</span><span className="mt-1 block muted">{formatPrice(market.lowPrice)}</span></td>
                  <td className="py-3.5 pr-4 text-right muted tabular-nums">{formatVolume(market.quoteVolume)} USDT</td>
                </tr>;
              })}
            </tbody>
          </table>
          {!rows.length && <div className="p-10 text-center text-sm muted">{health === "DATA_UNAVAILABLE" ? "Live market data cannot be displayed while the provider is unavailable." : "Loading verified Binance market data…"}</div>}
        </div>
      </section>
      <p className="mt-3 text-xs muted">Source: Binance Spot public market data. 24h values are rolling-window statistics. Data is informational and is not used as settlement evidence.</p>
    </div>
  );
}

function MarketStatus({ status }: { status: "CONNECTING" | "LIVE" | "DATA_UNAVAILABLE" }) {
  const live = status === "LIVE";
  return <span role="status" className={`inline-flex items-center gap-2 rounded border px-3 py-1.5 text-xs font-bold ${live ? "border-[var(--positive)]/30 bg-[var(--positive)]/10 positive" : "border-[var(--negative)]/30 bg-[var(--negative)]/10 negative"}`}><span className={`size-2 rounded-full ${live ? "animate-pulse bg-[var(--positive)]" : "bg-[var(--negative)]"}`} />{live ? "LIVE" : status === "CONNECTING" ? "CONNECTING" : "DATA UNAVAILABLE"}</span>;
}

function formatPrice(raw: string) {
  const value = Number(raw);
  return Number.isFinite(value) ? value.toLocaleString("en-US", { maximumFractionDigits: value < 1 ? 8 : 2 }) : "—";
}

function formatVolume(raw: string) {
  const value = Number(raw);
  return Number.isFinite(value) ? value.toLocaleString("en-US", { maximumFractionDigits: 0 }) : "—";
}
