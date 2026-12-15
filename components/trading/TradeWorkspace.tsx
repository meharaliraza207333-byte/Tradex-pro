"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { BarChart3, ChevronDown, WifiOff, X } from "lucide-react";
import { CandlestickChart, type ChartCandle } from "@/components/trading/CandlestickChart";
import { useLiveMarkets } from "@/components/markets/use-live-markets";

const assets = ["BTC", "ETH", "BNB", "SOL", "XRP"];
const timeframes = ["1m", "5m", "15m", "1h", "4h"] as const;
const durations = ["30 sec", "60 sec", "5 min"];
const amounts = ["25", "50", "100", "250"];

export function TradeWorkspace() {
  const searchParams = useSearchParams();
  const symbol = searchParams.get("symbol")?.toUpperCase() ?? "BTC";
  const initialAsset = assets.includes(symbol) ? symbol : "BTC";
  return <TradeTerminal key={initialAsset} initialAsset={initialAsset} />;
}

function TradeTerminal({ initialAsset }: { initialAsset: string }) {
  const { markets, health, candleUpdates, streamLive } = useLiveMarkets();
  const [asset, setAsset] = useState(initialAsset);
  const [timeframe, setTimeframe] = useState<(typeof timeframes)[number]>("15m");
  const [direction, setDirection] = useState<"UP" | "DOWN">("UP");
  const [amount, setAmount] = useState("100");
  const [duration, setDuration] = useState("60 sec");
  const [tab, setTab] = useState("Active contracts");
  const [modal, setModal] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [validation, setValidation] = useState("");
  const [candleRetry, setCandleRetry] = useState(0);
  const [candleResult, setCandleResult] = useState<{ key: string; candles: ChartCandle[]; unavailable: boolean; message: string }>({ key: "", candles: [], unavailable: false, message: "" });
  const market = markets.find((item) => item.symbol === `${asset}USDT`);
  const chartKey = `${asset}USDT:${timeframe}`;
  const baseCandles = candleResult.key === chartKey ? candleResult.candles : [];
  const liveCandle = candleUpdates[chartKey];
  const candles = mergeCandle(baseCandles, streamLive ? liveCandle : undefined);
  const chartUnavailable = candleResult.key === chartKey && candleResult.unavailable;
  const chartError = candleResult.key === chartKey ? candleResult.message : "Loading live candles…";
  const numericAmount = Number(amount);
  const previewAmount = Number.isFinite(numericAmount) ? numericAmount : 0;

  useEffect(() => {
    const controller = new AbortController();
    void fetch(`/api/v1/markets/${asset}USDT/candles?interval=${timeframe}&limit=100`, { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const result = await response.json() as { success?: boolean; data?: { candles?: ChartCandle[] }; message?: string; code?: string };
        if (!response.ok || !result.success || !Array.isArray(result.data?.candles)) {
          throw new Error(result.message || result.code || `Market API returned HTTP ${response.status}.`);
        }
        setCandleResult({ key: `${asset}USDT:${timeframe}`, candles: result.data.candles, unavailable: false, message: "" });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setCandleResult({ key: `${asset}USDT:${timeframe}`, candles: [], unavailable: true, message: marketDataErrorMessage(error) });
      });
    return () => controller.abort();
  }, [asset, timeframe, candleRetry]);

  function openPreview() {
    if (!Number.isFinite(previewAmount) || previewAmount <= 0) {
      setValidation("Enter a positive illustrative amount to preview.");
      return;
    }
    setValidation("");
    setModal(true);
  }

  return <div className="min-h-[calc(100vh-64px)] bg-[var(--background)] p-2 sm:p-4">
    <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-full bg-[#f0b90b18] text-sm font-bold accent">{asset[0]}</span><div className="relative"><label htmlFor="market-select" className="sr-only">Select market pair</label><select id="market-select" value={asset} onChange={(event) => setAsset(event.target.value)} className="appearance-none bg-transparent pr-6 text-lg font-bold outline-none">{assets.map((item) => <option key={item} value={item}>{item}/USDT</option>)}</select><ChevronDown size={14} className="pointer-events-none absolute right-1 top-1/2 -translate-y-1/2 muted" /><p className="text-[10px] muted">Binance Spot · public data</p></div></div>
      <div className="flex items-center gap-3 sm:gap-5"><div><span className="block text-[10px] muted">Live price</span><b className="text-sm sm:text-base">{market ? formatPrice(market.price) : "—"}</b></div><div><span className="block text-[10px] muted">24h change</span><b className={`text-xs ${market && market.priceChangePercent >= 0 ? "positive" : "negative"}`}>{market ? `${market.priceChangePercent >= 0 ? "+" : ""}${market.priceChangePercent.toFixed(2)}%` : "—"}</b></div><span className={`rounded border px-2.5 py-1 text-[10px] font-bold ${health === "LIVE" ? "border-[var(--positive)]/30 bg-[var(--positive)]/10 positive" : "border-[var(--negative)]/30 bg-[var(--negative)]/10 negative"}`}>{health === "LIVE" ? "LIVE" : "DATA UNAVAILABLE"}</span></div>
    </div>
    <div className="mb-3 rounded border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs leading-5 muted"><b className="text-[var(--foreground)]">Binance Spot market data.</b> UP/DOWN controls are preview-only; order placement and balance changes are unavailable.</div>
    <div className="grid gap-2 xl:grid-cols-[minmax(0,1fr)_280px]">
      <section className="panel min-w-0 overflow-hidden rounded-sm">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-3 py-2"><div className="flex items-center gap-1 overflow-x-auto">{timeframes.map((item) => <button key={item} onClick={() => setTimeframe(item)} className={`rounded px-2 py-1 text-xs transition-colors ${timeframe === item ? "bg-[#f0b90b18] accent" : "muted hover:text-[var(--foreground)]"}`}>{item}</button>)}<span className="mx-1 h-4 w-px bg-[var(--border)]" /><BarChart3 size={14} className="muted" /><span className="text-xs muted">Binance Spot candlesticks</span></div><span className={`hidden text-[10px] sm:block ${health === "DATA_UNAVAILABLE" ? "negative" : "muted"}`}>{health === "DATA_UNAVAILABLE" ? "DATA UNAVAILABLE" : streamLive ? "LIVE KLINE STREAM" : candles.length ? "REST CANDLE SNAPSHOT" : "WAITING FOR DATA"}</span></div>
        {market && candles.length > 0 && <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-[var(--border)] px-3 py-2 text-[10px] muted"><span>O <b className="text-[var(--foreground)]">{formatPrice(candles[candles.length - 1].open)}</b></span><span>H <b className="positive">{formatPrice(candles[candles.length - 1].high)}</b></span><span>L <b className="negative">{formatPrice(candles[candles.length - 1].low)}</b></span><span>C <b className="text-[var(--foreground)]">{formatPrice(candles[candles.length - 1].close)}</b></span><span className="ml-auto">Interval <b className="text-[var(--foreground)]">{timeframe}</b></span></div>}
        {chartUnavailable && !candles.length ? (
          <div className="relative grid h-[300px] place-items-center overflow-hidden p-5 sm:h-[440px]" role="status" aria-live="polite">
            <div aria-hidden="true" className="pointer-events-none absolute inset-0">
              {[25, 50, 75].map((position) => <span key={`h-${position}`} className="absolute inset-x-0 border-t border-dashed border-[var(--border)]" style={{ top: `${position}%` }} />)}
              {[25, 50, 75].map((position) => <span key={`v-${position}`} className="absolute inset-y-0 border-l border-dashed border-[var(--border)]" style={{ left: `${position}%` }} />)}
            </div>
            <div className="relative z-10 w-full max-w-md rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5 text-center shadow-xl sm:p-6">
              <span className="mx-auto grid size-11 place-items-center rounded-full border border-[var(--negative)]/30 bg-[var(--negative)]/10 negative"><WifiOff size={19} /></span>
              <p className="mt-3 text-[10px] font-bold tracking-[.14em] negative">LIVE FEED DISCONNECTED</p>
              <h2 className="mt-1 text-base font-semibold">Candles aren’t available</h2>
              <p className="mt-2 text-xs leading-5 muted">{chartError}</p>
              <p className="mt-2 text-[10px] muted">Only verified Binance data is shown here. No sample candles are generated.</p>
              <button type="button" onClick={() => setCandleRetry((count) => count + 1)} className="mt-4 rounded border border-[var(--border)] px-4 py-2 text-xs font-semibold transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]">Retry connection</button>
            </div>
          </div>
        ) : <CandlestickChart timeframe={timeframe} zoom={zoom} candles={candles} onZoom={setZoom} />}
        {candles.length > 0 && <div className="border-t border-[var(--border)] px-3 py-2 text-[10px] muted">Live Binance Spot kline updates · informational only · not settlement evidence</div>}
      </section>
      <aside className="panel rounded-sm p-3"><div className="mb-3 flex items-center justify-between"><span className="text-sm font-bold">UP / DOWN demo</span><span className="text-[10px] negative">Trading disabled</span></div><div className="grid grid-cols-2 gap-1 rounded bg-[var(--surface)] p-1"><button type="button" aria-pressed={direction === "UP"} onClick={() => setDirection("UP")} className={`h-10 rounded text-sm font-bold transition-colors ${direction === "UP" ? "bg-[var(--positive)] text-[#0b0e11]" : "muted hover:text-[var(--foreground)]"}`}>UP</button><button type="button" aria-pressed={direction === "DOWN"} onClick={() => setDirection("DOWN")} className={`h-10 rounded text-sm font-bold transition-colors ${direction === "DOWN" ? "bg-[var(--negative)] text-white" : "muted hover:text-[var(--foreground)]"}`}>DOWN</button></div><label htmlFor="contract-amount" className="mt-4 block text-xs font-semibold muted">Illustrative amount<span className="mt-1 flex h-10 items-center rounded border border-[var(--border)] bg-[var(--surface)] px-3 focus-within:border-[var(--accent)]"><input id="contract-amount" type="number" min="0" inputMode="decimal" value={amount} onChange={(event) => { setAmount(event.target.value); setValidation(""); }} className="w-full bg-transparent font-bold text-[var(--foreground)] outline-none" /><span className="text-xs muted">USDT</span></span></label><div className="mt-2 flex gap-1">{amounts.map((value) => <button type="button" key={value} onClick={() => { setAmount(value); setValidation(""); }} className="flex-1 rounded border border-[var(--border)] py-1 text-[10px] muted transition hover:border-[var(--accent)] hover:text-[var(--accent)]">{value}</button>)}</div><p className="mt-4 text-xs font-semibold muted">Example duration · not configured</p><div className="mt-1 grid grid-cols-3 gap-1">{durations.map((item) => <button type="button" key={item} aria-pressed={duration === item} onClick={() => setDuration(item)} className={`rounded border py-2 text-[10px] font-semibold transition-colors ${duration === item ? "border-[var(--accent)] bg-[#f0b90b18] accent" : "border-[var(--border)] muted hover:text-[var(--foreground)]"}`}>{item}</button>)}</div><div className="mt-4 space-y-2 rounded bg-[var(--surface)] p-3 text-xs"><p className="flex justify-between"><span className="muted">Direction</span><b className={direction === "UP" ? "positive" : "negative"}>{direction}</b></p><p className="flex justify-between"><span className="muted">Payout rules</span><b className="negative">NOT CONFIGURED</b></p><p className="flex justify-between"><span className="muted">Demo input</span><b>{previewAmount.toFixed(2)} USDT</b></p></div>{validation && <p role="alert" className="mt-2 text-xs negative">{validation}</p>}<button type="button" onClick={openPreview} className="mt-3 h-11 w-full rounded bg-[var(--elevated)] text-sm font-bold text-[var(--foreground)] transition-colors hover:bg-[var(--border)]">Review demo parameters</button><p className="mt-3 text-center text-[10px] muted">Preview only. No order or balance change occurs.</p></aside>
    </div>
    <section className="panel mt-2 rounded-sm"><div className="flex gap-5 border-b border-[var(--border)] px-3">{["Active contracts", "History"].map((item) => <button key={item} onClick={() => setTab(item)} className={`py-3 text-xs font-semibold ${tab === item ? "border-b-2 border-[var(--accent)] accent" : "muted"}`}>{item}</button>)}</div><div className="p-8 text-center text-sm muted"><p className="font-semibold text-[var(--foreground)]">{tab} unavailable</p><p className="mt-1">Contract records are not connected to a verified trading backend.</p></div></section>
    {modal && <div className="fixed inset-0 z-[60] grid place-items-center bg-black/70 p-4" role="dialog" aria-modal="true" aria-labelledby="trade-preview-title"><div className="panel animate-modal w-full max-w-sm rounded-lg p-5 shadow-2xl"><div className="flex items-center justify-between"><h2 id="trade-preview-title" className="font-bold">Demo parameter preview</h2><button type="button" aria-label="Close preview" onClick={() => setModal(false)} className="grid size-8 place-items-center rounded muted hover:bg-[var(--elevated)]"><X size={18} /></button></div><div className="mt-4 space-y-3 rounded bg-[var(--surface)] p-4 text-sm"><p className="flex justify-between"><span className="muted">Pair</span><b>{asset}/USDT</b></p><p className="flex justify-between"><span className="muted">Direction</span><b className={direction === "UP" ? "positive" : "negative"}>{direction}</b></p><p className="flex justify-between"><span className="muted">Input</span><b>{previewAmount.toFixed(2)} USDT</b></p><p className="flex justify-between"><span className="muted">Selected duration</span><b>{duration}</b></p><p className="flex justify-between"><span className="muted">Payout</span><b className="negative">NOT CONFIGURED</b></p></div><p className="mt-3 text-xs leading-5 muted">No contract is placed. Spot data is not used as contract settlement evidence.</p><button type="button" onClick={() => setModal(false)} className="mt-4 h-10 w-full rounded bg-[var(--accent)] text-sm font-bold text-[#0b0e11]">Close preview</button></div></div>}
  </div>;
}

function formatPrice(raw: string) {
  const value = Number(raw);
  return Number.isFinite(value) ? value.toLocaleString("en-US", { maximumFractionDigits: value < 1 ? 8 : 2 }) : "—";
}

function marketDataErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : "";
  if (/API_NOT_CONFIGURED|API_INTERNAL_URL|API_URL_INVALID|API_UNAVAILABLE/i.test(message)) {
    return "The market data service isn’t connected in this preview. Verified candles will appear when the service is available.";
  }
  if (/binance|candle/i.test(message)) {
    return "Binance Spot didn’t return candle data for this pair and interval. Try again shortly.";
  }
  return "We couldn’t load verified candle data. Check the connection and retry.";
}

function mergeCandle(candles: ChartCandle[], update?: ChartCandle) {
  if (!update) return candles;
  const index = candles.findIndex((candle) => candle.openTime === update.openTime);
  if (index < 0) return [...candles, update].slice(-100);
  return candles.map((candle, itemIndex) => itemIndex === index ? update : candle);
}
