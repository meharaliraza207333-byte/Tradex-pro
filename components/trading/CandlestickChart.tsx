"use client";

import { useRef } from "react";
import { Maximize2, Minus, ZoomIn } from "lucide-react";

export type ChartCandle = { openTime: number; open: string; high: string; low: string; close: string; volume: string; closeTime: number };
const chartHeight = 380;
const chartWidth = 900;
const plotTop = 22;
const plotBottom = 326;
const plotLeft = 12;
const plotRight = 790;

export function CandlestickChart({ timeframe, zoom, candles, onZoom }: { timeframe: string; zoom: number; candles: ChartCandle[]; onZoom: (zoom: number) => void }) {
  const chartRef = useRef<HTMLDivElement>(null);
  if (!candles.length) return <div className="grid h-[300px] place-items-center text-sm muted sm:h-[440px]">DATA UNAVAILABLE · Candles require a live provider response.</div>;
  const prices = candles.flatMap((candle) => [Number(candle.high), Number(candle.low)]).filter(Number.isFinite);
  const maxPrice = Math.max(...prices);
  const minPrice = Math.min(...prices);
  const range = maxPrice - minPrice || maxPrice * 0.001 || 1;
  const priceY = (price: number) => plotTop + ((maxPrice - price) / range) * (plotBottom - plotTop);
  const candleWidth = Math.max(2, Math.min(9, (plotRight - plotLeft) / candles.length * 0.68));
  const gap = (plotRight - plotLeft) / candles.length;
  const viewWidth = chartWidth / zoom;
  const viewX = (chartWidth - viewWidth) / 2;
  const last = candles[candles.length - 1];
  const lastPrice = Number(last.close);

  return <div ref={chartRef} className="relative min-w-0 bg-[var(--card)]">
    <div className="absolute right-[90px] top-2 z-10 hidden items-center gap-1 sm:flex">
      <button aria-label="Zoom out chart" onClick={() => onZoom(Math.max(0.7, Number((zoom - 0.1).toFixed(1))))} className="grid size-7 place-items-center rounded muted hover:bg-[var(--elevated)] hover:text-[var(--foreground)]"><Minus size={14} /></button>
      <button aria-label="Zoom in chart" onClick={() => onZoom(Math.min(2, Number((zoom + 0.1).toFixed(1))))} className="grid size-7 place-items-center rounded muted hover:bg-[var(--elevated)] hover:text-[var(--foreground)]"><ZoomIn size={14} /></button>
      <button aria-label="Toggle fullscreen chart" onClick={() => { if (!chartRef.current) return; if (document.fullscreenElement) void document.exitFullscreen(); else void chartRef.current.requestFullscreen(); }} className="grid size-7 place-items-center rounded muted hover:bg-[var(--elevated)] hover:text-[var(--foreground)]"><Maximize2 size={14} /></button>
    </div>
    <div className="h-[300px] w-full sm:h-[440px]">
      <svg role="img" aria-label={`${timeframe} Binance Spot candlestick chart`} viewBox={`${viewX} 0 ${viewWidth} ${chartHeight}`} preserveAspectRatio="none" className="h-full w-full">
        <rect x="0" y="0" width={chartWidth} height={chartHeight} fill="var(--card)" />
        {[0, 1, 2, 3, 4, 5].map((index) => {
          const y = plotTop + index * ((plotBottom - plotTop) / 5);
          const price = maxPrice - index * (range / 5);
          return <g key={index}><line x1={plotLeft} x2={chartWidth} y1={y} y2={y} stroke="var(--border)" strokeWidth="1" strokeDasharray="3 4" /><text x="800" y={y + 3} fill="var(--muted)" fontSize="10">{formatPrice(price)}</text></g>;
        })}
        {[0, 1, 2, 3, 4].map((index) => { const x = plotLeft + index * ((plotRight - plotLeft) / 4); return <line key={index} x1={x} x2={x} y1={plotTop} y2={plotBottom} stroke="var(--border)" strokeWidth="1" strokeDasharray="3 4" />; })}
        {candles.map((candle, index) => {
          const open = Number(candle.open); const close = Number(candle.close); const high = Number(candle.high); const low = Number(candle.low);
          if (![open, close, high, low].every(Number.isFinite)) return null;
          const x = plotLeft + gap * index + gap / 2; const up = close >= open; const color = up ? "var(--positive)" : "var(--negative)";
          const top = priceY(Math.max(open, close)); const bottom = priceY(Math.min(open, close));
          return <g key={candle.openTime}><line x1={x} x2={x} y1={priceY(high)} y2={priceY(low)} stroke={color} strokeWidth="1" /><rect x={x - candleWidth / 2} y={top} width={candleWidth} height={Math.max(1.5, bottom - top)} fill={color} /></g>;
        })}
        <line x1={plotLeft} x2={chartWidth} y1={priceY(lastPrice)} y2={priceY(lastPrice)} stroke="var(--accent)" strokeWidth="1" strokeDasharray="4 3" />
        <text x="800" y={priceY(lastPrice) - 5} fill="var(--accent)" fontSize="10">{formatPrice(lastPrice)}</text>
        {[0, 1, 2, 3, 4].map((index) => { const candle = candles[Math.min(candles.length - 1, Math.floor(index * (candles.length - 1) / 4))]; return <text key={index} x={plotLeft + index * ((plotRight - plotLeft) / 4)} y="360" fill="var(--muted)" fontSize="10">{new Date(candle.openTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</text>; })}
      </svg>
    </div>
  </div>;
}

function formatPrice(price: number) {
  return Number.isFinite(price) ? price.toLocaleString("en-US", { maximumFractionDigits: price < 1 ? 8 : 2 }) : "—";
}
