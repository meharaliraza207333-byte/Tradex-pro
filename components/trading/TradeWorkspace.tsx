"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { BarChart3, ChevronDown, Clock3, Search, X } from "lucide-react";
import { demoMarkets } from "@/data/mock";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { CandlestickChart } from "@/components/trading/CandlestickChart";

const timeframes = ["1m", "5m", "15m", "1h", "4h", "1D"];
const durations = ["30 sec", "60 sec", "5 min"];
const amounts = ["25", "50", "100", "250"];

export function TradeWorkspace() {
  const searchParams = useSearchParams();
  const symbol = searchParams.get("symbol");
  const initialAsset = demoMarkets.some((item) => item.symbol === symbol) ? symbol ?? "BTC" : "BTC";
  return <TradeTerminal key={initialAsset} initialAsset={initialAsset} />;
}

function TradeTerminal({ initialAsset }: { initialAsset: string }) {
  const [asset, setAsset] = useState(initialAsset);
  const [timeframe, setTimeframe] = useState("15m");
  const [direction, setDirection] = useState<"UP" | "DOWN">("UP");
  const [amount, setAmount] = useState("100");
  const [duration, setDuration] = useState("60 sec");
  const [tab, setTab] = useState("Active contracts");
  const [modal, setModal] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [validation, setValidation] = useState("");
  const selected = demoMarkets.find((item) => item.symbol === asset) ?? demoMarkets[0];
  const numericAmount = Number(amount);
  const previewAmount = Number.isFinite(numericAmount) ? numericAmount : 0;
  const canPreview = previewAmount >= 10;

  function openPreview() {
    if (!canPreview) {
      setValidation("Enter a demo amount of at least 10 USDT to preview.");
      return;
    }
    setValidation("");
    setModal(true);
  }

  return (
    <div className="min-h-[calc(100vh-64px)] bg-[var(--background)] p-2 sm:p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-full bg-[#f0b90b18] text-sm font-bold accent">{asset[0]}</span>
          <div className="relative">
            <label htmlFor="market-select" className="sr-only">Select market pair</label>
            <select id="market-select" value={asset} onChange={(event) => setAsset(event.target.value)} className="appearance-none bg-transparent pr-6 text-lg font-bold outline-none">
              {demoMarkets.map((item) => <option key={item.symbol} value={item.symbol}>{item.symbol}/USDT</option>)}
            </select>
            <ChevronDown size={14} className="pointer-events-none absolute right-1 top-1/2 -translate-y-1/2 muted" />
            <p className="text-[10px] muted">Demo market · sample chart</p>
          </div>
        </div>
        <div className="flex items-center gap-3 sm:gap-5">
          <div><span className="block text-[10px] muted">Last price</span><b className="text-sm sm:text-base">{selected.price}</b></div>
          <div><span className="block text-[10px] muted">24h change</span><b className={`text-xs ${selected.change >= 0 ? "positive" : "negative"}`}>{selected.change >= 0 ? "+" : ""}{selected.change}%</b></div>
          <div className="hidden sm:block"><span className="block text-[10px] muted">24h volume</span><b className="text-xs">{selected.volume}</b></div>
          <span className="rounded border border-[#f0b90b44] bg-[#f0b90b12] px-2.5 py-1 text-[10px] font-bold accent">DEMO ONLY</span>
        </div>
      </div>

      <div className="grid gap-2 xl:grid-cols-[190px_minmax(0,1fr)_280px]">
        <OrderBook />

        <section className="panel min-w-0 overflow-hidden rounded-sm">
          <div className="flex items-center justify-between border-b border-[var(--border)] px-3 py-2">
            <div className="flex items-center gap-1 overflow-x-auto">
              {timeframes.map((item) => (
                <button key={item} onClick={() => setTimeframe(item)} className={`rounded px-2 py-1 text-xs transition-colors ${timeframe === item ? "bg-[#f0b90b18] accent" : "muted hover:text-[var(--foreground)]"}`}>{item}</button>
              ))}
              <span className="mx-1 h-4 w-px bg-[var(--border)]" />
              <BarChart3 size={14} className="muted" />
              <span className="text-xs muted">Candlesticks</span>
            </div>
            <span className="hidden text-[10px] muted sm:block">DEMO CHART</span>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-[var(--border)] px-3 py-2 text-[10px] muted">
            <span>O <b className="text-[var(--foreground)]">{selected.price}</b></span>
            <span>H <b className="positive">{selected.high}</b></span>
            <span>L <b className="negative">{selected.low}</b></span>
            <span>C <b className="text-[var(--foreground)]">{selected.price}</b></span>
            <span className="ml-auto">Interval <b className="text-[var(--foreground)]">{timeframe}</b></span>
          </div>
          <CandlestickChart timeframe={timeframe} zoom={zoom} marketPrice={Number(selected.price.replace(/[$,]/g, ""))} onZoom={setZoom} />
          <div className="flex items-center justify-between border-t border-[var(--border)] px-3 py-2 text-[10px] muted">
            <span>Sample price action</span><span className="positive">▂ ▃ ▅ ▄ ▆ ▇ ▃ ▅ ▄ ▆ ▇ ▂ ▄ ▅</span>
          </div>
        </section>

        <aside className="panel rounded-sm p-3">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-sm font-bold">UP / DOWN preview</span>
            <span className="text-[10px] muted">Demo balance $6,850.40</span>
          </div>
          <div className="grid grid-cols-2 gap-1 rounded bg-[var(--surface)] p-1">
            <button type="button" aria-pressed={direction === "UP"} onClick={() => setDirection("UP")} className={`h-10 rounded text-sm font-bold transition-colors ${direction === "UP" ? "bg-[var(--positive)] text-[#0b0e11]" : "muted hover:text-[var(--foreground)]"}`}>UP</button>
            <button type="button" aria-pressed={direction === "DOWN"} onClick={() => setDirection("DOWN")} className={`h-10 rounded text-sm font-bold transition-colors ${direction === "DOWN" ? "bg-[var(--negative)] text-white" : "muted hover:text-[var(--foreground)]"}`}>DOWN</button>
          </div>
          <label htmlFor="contract-amount" className="mt-4 block text-xs font-semibold muted">Demo amount
            <span className="mt-1 flex h-10 items-center rounded border border-[var(--border)] bg-[var(--surface)] px-3 focus-within:border-[var(--accent)]">
              <input id="contract-amount" type="number" min="10" inputMode="decimal" value={amount} onChange={(event) => { setAmount(event.target.value); setValidation(""); }} className="w-full bg-transparent font-bold text-[var(--foreground)] outline-none" />
              <span className="text-xs muted">USDT</span>
            </span>
          </label>
          <div className="mt-2 flex gap-1">
            {amounts.map((value) => <button type="button" key={value} onClick={() => { setAmount(value); setValidation(""); }} className="flex-1 rounded border border-[var(--border)] py-1 text-[10px] muted transition hover:border-[var(--accent)] hover:text-[var(--accent)]">{value}</button>)}
          </div>
          <p className="mt-4 text-xs font-semibold muted">Contract duration</p>
          <div className="mt-1 grid grid-cols-3 gap-1">
            {durations.map((item) => <button type="button" key={item} aria-pressed={duration === item} onClick={() => setDuration(item)} className={`rounded border py-2 text-[10px] font-semibold transition-colors ${duration === item ? "border-[var(--accent)] bg-[#f0b90b18] accent" : "border-[var(--border)] muted hover:text-[var(--foreground)]"}`}>{item}</button>)}
          </div>
          <div className="mt-4 space-y-2 rounded bg-[var(--surface)] p-3 text-xs">
            <p className="flex justify-between"><span className="muted">Direction</span><b className={direction === "UP" ? "positive" : "negative"}>{direction}</b></p>
            <p className="flex justify-between"><span className="muted">Illustrative payout</span><b className="positive">+{(previewAmount * 0.82).toFixed(2)} USDT</b></p>
            <p className="flex justify-between"><span className="muted">Demo amount</span><b>{previewAmount.toFixed(2)} USDT</b></p>
          </div>
          {validation && <p role="alert" className="mt-2 text-xs negative">{validation}</p>}
          <button type="button" onClick={openPreview} className={`mt-3 h-11 w-full rounded text-sm font-bold transition-opacity hover:opacity-90 ${direction === "UP" ? "bg-[var(--positive)] text-[#0b0e11]" : "bg-[var(--negative)] text-white"}`}>Preview {direction} contract</button>
          <p className="mt-3 text-center text-[10px] muted">Sample calculation only. No order or balance change occurs.</p>
        </aside>
      </div>

      <section className="panel mt-2 rounded-sm">
        <div className="flex gap-5 border-b border-[var(--border)] px-3">
          {["Active contracts", "History"].map((item) => (
            <button key={item} onClick={() => setTab(item)} className={`py-3 text-xs font-semibold ${tab === item ? "border-b-2 border-[var(--accent)] accent" : "muted"}`}>{item}<span className="ml-1 text-[10px] muted">DEMO</span></button>
          ))}
        </div>
        {tab === "Active contracts"
          ? <div className="grid gap-2 p-3 sm:grid-cols-2"><ContractCard pair={`${asset}/USDT`} side={direction} amount={previewAmount} duration={duration} /><ContractCard pair="ETH/USDT" side="UP" amount={100} duration="30 sec" /></div>
          : <div className="overflow-x-auto p-3"><table className="w-full min-w-[560px] text-left text-xs"><thead className="muted"><tr><th className="pb-3">Pair</th><th>Side</th><th>Amount</th><th>Sample result</th><th>Time</th></tr></thead><tbody><tr className="border-t border-[var(--border)]"><td className="py-3 font-semibold">BTC/USDT</td><td className="positive">UP</td><td>100 USDT</td><td><StatusBadge status="Demo sample" /></td><td className="muted">Today, 09:18</td></tr></tbody></table></div>}
      </section>

      {modal && (
        <div className="fixed inset-0 z-[60] grid place-items-center bg-black/70 p-4" role="dialog" aria-modal="true" aria-labelledby="trade-preview-title">
          <div className="panel animate-modal w-full max-w-sm rounded-lg p-5 shadow-2xl">
            <div className="flex items-center justify-between"><h2 id="trade-preview-title" className="font-bold">Demo contract preview</h2><button type="button" aria-label="Close preview" onClick={() => setModal(false)} className="grid size-8 place-items-center rounded muted hover:bg-[var(--elevated)]"><X size={18} /></button></div>
            <div className="mt-4 space-y-3 rounded bg-[var(--surface)] p-4 text-sm">
              <p className="flex justify-between"><span className="muted">Pair</span><b>{asset}/USDT</b></p>
              <p className="flex justify-between"><span className="muted">Direction</span><b className={direction === "UP" ? "positive" : "negative"}>{direction}</b></p>
              <p className="flex justify-between"><span className="muted">Amount</span><b>{previewAmount.toFixed(2)} USDT</b></p>
              <p className="flex justify-between"><span className="muted">Duration</span><b>{duration}</b></p>
              <p className="flex justify-between"><span className="muted">Illustrative payout</span><b className="positive">+{(previewAmount * 0.82).toFixed(2)} USDT</b></p>
            </div>
            <p className="mt-3 text-xs leading-5 muted">Frontend-only sample. This does not place an order, move funds, or guarantee an outcome.</p>
            <button type="button" onClick={() => setModal(false)} className="mt-4 h-10 w-full rounded bg-[var(--accent)] text-sm font-bold text-[#0b0e11]">Close preview</button>
          </div>
        </div>
      )}
    </div>
  );
}

function ContractCard({ pair, side, amount, duration }: { pair: string; side: "UP" | "DOWN"; amount: number; duration: string }) {
  return (
    <div className="rounded border border-[var(--border)] bg-[var(--surface)] p-3">
      <div className="flex justify-between"><b className="text-xs">{pair}</b><StatusBadge status="Demo sample" /></div>
      <div className="mt-3 grid grid-cols-3 text-[10px]">
        <span className="muted">Side<b className={`mt-1 block ${side === "UP" ? "positive" : "negative"}`}>{side}</b></span>
        <span className="muted">Amount<b className="mt-1 block text-[var(--foreground)]">{amount.toFixed(2)} USDT</b></span>
        <span className="muted">Duration<b className="mt-1 flex items-center gap-1 text-[var(--foreground)]"><Clock3 size={11} />{duration}</b></span>
      </div>
    </div>
  );
}

function OrderBook() {
  const asks = ["68,020.18", "68,018.90", "68,016.44", "68,012.70", "68,010.21"];
  const bids = ["68,006.22", "68,004.75", "68,002.10", "67,998.90", "67,995.16"];
  return (
    <aside className="panel hidden rounded-sm p-3 xl:block">
      <div className="mb-3 flex items-center justify-between"><b className="text-xs">Order book</b><span className="text-[10px] muted">SAMPLE</span></div>
      <div className="grid grid-cols-3 text-[10px] muted"><span>Price (USDT)</span><span className="text-right">Amount</span><span className="text-right">Total</span></div>
      <div className="mt-3 space-y-2 text-[10px]">
        {asks.map((price, index) => <div className="grid grid-cols-3" key={price}><span className="negative">{price}</span><span className="text-right">{(0.02 + index * 0.01).toFixed(3)}</span><span className="text-right muted">{(341 + index * 74).toFixed(2)}</span></div>)}
      </div>
      <div className="my-3 border-y border-[var(--border)] py-2 text-center text-sm font-bold accent">$68,008.32</div>
      <div className="space-y-2 text-[10px]">
        {bids.map((price, index) => <div className="grid grid-cols-3" key={price}><span className="positive">{price}</span><span className="text-right">{(0.03 + index * 0.02).toFixed(3)}</span><span className="text-right muted">{(218 + index * 41).toFixed(2)}</span></div>)}
      </div>
      <div className="mt-5 flex items-center gap-2 border-t border-[var(--border)] pt-3 text-[10px] muted"><Search size={12} /> Sample market trades</div>
    </aside>
  );
}
