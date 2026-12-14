"use client";

import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Star } from "lucide-react";
import { demoMarkets } from "@/data/mock";
import { PageHeader } from "@/components/shared/PageHeader";
import { SearchInput } from "@/components/shared/SearchInput";
import { Sparkline } from "@/components/shared/Sparkline";
import { Toast } from "@/components/shared/Toast";

const marketOrder = ["BTC", "ETH", "BNB", "SOL", "XRP"];

export function MarketsWorkspace() {
  const searchParams = useSearchParams();
  const initialSearch = searchParams.get("search") ?? "";
  return <MarketsContent key={initialSearch} initialSearch={initialSearch} />;
}

function MarketsContent({ initialSearch }: { initialSearch: string }) {
  const [search, setSearch] = useState(initialSearch);
  const [filter, setFilter] = useState("All");
  const [favorites, setFavorites] = useState<string[]>(["BTC", "ETH"]);
  const [toast, setToast] = useState("");
  const rows = useMemo(() => demoMarkets
    .filter((asset) => {
      const matchesSearch = `${asset.name} ${asset.symbol}`.toLowerCase().includes(search.toLowerCase());
      const matchesFilter = filter === "All"
        || (filter === "Gainers" && asset.change > 0)
        || (filter === "Losers" && asset.change < 0)
        || (filter === "Favorites" && favorites.includes(asset.symbol));
      return matchesSearch && matchesFilter;
    })
    .sort((a, b) => marketOrder.indexOf(a.symbol) - marketOrder.indexOf(b.symbol)),
  [search, filter, favorites]);

  function toggleFavorite(symbol: string) {
    const wasFavorite = favorites.includes(symbol);
    setFavorites((current) => current.includes(symbol)
      ? current.filter((item) => item !== symbol)
      : [...current, symbol]);
    setToast(`${symbol} ${wasFavorite ? "removed from" : "added to"} demo favorites`);
  }

  return (
    <div className="mx-auto max-w-[1500px] p-4 sm:p-6">
      <PageHeader
        title="Markets"
        description="Explore demo spot markets and 24-hour performance"
        action={<span className="rounded border border-[#f0b90b44] bg-[#f0b90b12] px-3 py-1.5 text-xs font-bold accent">DEMO DATA</span>}
      />
      <section className="panel overflow-hidden rounded-lg">
        <div className="flex flex-col gap-3 border-b border-[var(--border)] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex w-full gap-1 overflow-x-auto sm:w-auto">
            {["All", "Gainers", "Losers", "Favorites"].map((item) => (
              <button
                key={item}
                onClick={() => setFilter(item)}
                className={`h-9 whitespace-nowrap rounded px-3 text-sm font-medium transition-colors ${filter === item ? "bg-[#f0b90b18] text-[var(--accent)]" : "muted hover:bg-[var(--surface)] hover:text-[var(--foreground)]"}`}
              >
                {item}
              </button>
            ))}
          </div>
          <div className="w-full sm:w-64">
            <SearchInput value={search} onChange={setSearch} placeholder="Search markets" />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[790px] text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--border)] text-xs muted">
                <th className="w-12 px-4 py-3" aria-label="Favorite" />
                <th className="py-3 pr-4 font-medium">Asset</th>
                <th className="py-3 pr-4 text-right font-medium">Last price</th>
                <th className="py-3 pr-4 text-right font-medium">24h change</th>
                <th className="py-3 pr-4 text-right font-medium">Trend</th>
                <th className="py-3 pr-4 text-right font-medium">24h high / low</th>
                <th className="py-3 pr-4 text-right font-medium">Volume</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((asset, index) => {
                const favorite = favorites.includes(asset.symbol);
                return (
                  <tr key={asset.symbol} className="border-b border-[var(--border)] last:border-0 transition-colors hover:bg-[var(--surface)]">
                    <td className="px-4">
                      <button
                        type="button"
                        aria-label={`${favorite ? "Remove" : "Add"} ${asset.name} ${favorite ? "from" : "to"} favorites`}
                        aria-pressed={favorite}
                        onClick={() => toggleFavorite(asset.symbol)}
                        className="grid size-8 place-items-center rounded text-[var(--muted)] hover:bg-[var(--elevated)] hover:text-[var(--accent)]"
                      >
                        <Star size={16} fill={favorite ? "currentColor" : "none"} className={favorite ? "text-[var(--accent)]" : ""} />
                      </button>
                    </td>
                    <td className="py-3.5 pr-4">
                      <div className="flex items-center gap-3">
                        <div className="grid size-9 place-items-center rounded-full bg-[var(--elevated)] text-xs font-bold accent">{asset.symbol.slice(0, 1)}</div>
                        <div><p className="font-semibold">{asset.symbol}<span className="ml-1 text-xs font-normal muted">/USDT</span></p><p className="text-xs muted">{asset.name}</p></div>
                      </div>
                    </td>
                    <td className="py-3.5 pr-4 text-right font-semibold">{asset.price}</td>
                    <td className={`py-3.5 pr-4 text-right font-semibold ${asset.change >= 0 ? "positive" : "negative"}`}>{asset.change >= 0 ? "+" : ""}{asset.change}%</td>
                    <td className="py-3.5 pr-4"><Sparkline seed={index + 2} positive={asset.change >= 0} /></td>
                    <td className="py-3.5 pr-4 text-right text-xs"><span className="block">{asset.high}</span><span className="mt-1 block muted">{asset.low}</span></td>
                    <td className="py-3.5 pr-4 text-right muted">{asset.volume}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {rows.length === 0 && <div className="p-10 text-center text-sm muted">No matching demo assets</div>}
        </div>
      </section>
      <Toast message={toast} onClose={() => setToast("")} />
    </div>
  );
}
