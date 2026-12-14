"use client";

import { useMemo, useRef } from "react";
import { Maximize2, Minus, ZoomIn } from "lucide-react";

const chartHeight = 370;
const chartWidth = 720;
const plotTop = 22;
const plotBottom = 322;
const plotLeft = 18;
const plotRight = 650;
const candlesCount = 40;

export function CandlestickChart({ timeframe, zoom, marketPrice, onZoom }: { timeframe: string; zoom: number; marketPrice: number; onZoom: (zoom: number) => void }) {
  const chartRef = useRef<HTMLDivElement>(null);
  const candles = useMemo(() => {
    const seed = ["1m", "5m", "15m", "1h", "4h", "1D"].indexOf(timeframe) + 1;
    return Array.from({ length: candlesCount }, (_, index) => {
      const trend = (index - candlesCount / 2) * 0.00015;
      const close = marketPrice * (1 + Math.sin((index + seed) * (0.53 + seed * 0.025)) * 0.003 + trend);
      const open = close * (1 + Math.sin((index + 3) * 1.31) * 0.001);
      return {
        open,
        close,
        high: Math.max(open, close) * (1 + 0.001 + (index % 4) * 0.0001),
        low: Math.min(open, close) * (1 - 0.001 - (index % 3) * 0.0001),
      };
    });
  }, [marketPrice, timeframe]);
  const prices = candles.flatMap((candle) => [candle.high, candle.low]);
  const maxPrice = Math.max(...prices);
  const minPrice = Math.min(...prices);
  const priceY = (price: number) => plotTop + ((maxPrice - price) / (maxPrice - minPrice)) * (plotBottom - plotTop);
  const candleWidth = 8;
  const gap = (plotRight - plotLeft) / candlesCount;
  const viewWidth = chartWidth / zoom;
  const viewX = (chartWidth - viewWidth) / 2;
  const labels = ["09:00", "12:00", "15:00", "18:00", "21:00"];

  return (
    <div ref={chartRef} className="relative min-w-0 bg-[var(--card)]">
      <div className="absolute right-2 top-2 z-10 hidden items-center gap-1 sm:flex">
        <button aria-label="Zoom out chart" onClick={() => onZoom(Math.max(0.8, Number((zoom - 0.1).toFixed(1))))} className="grid size-7 place-items-center rounded text-[var(--muted)] hover:bg-[var(--elevated)] hover:text-[var(--foreground)]"><Minus size={14} /></button>
        <button aria-label="Zoom in chart" onClick={() => onZoom(Math.min(1.6, Number((zoom + 0.1).toFixed(1))))} className="grid size-7 place-items-center rounded text-[var(--muted)] hover:bg-[var(--elevated)] hover:text-[var(--foreground)]"><ZoomIn size={14} /></button>
        <button
          aria-label="Toggle fullscreen chart"
          onClick={() => {
            if (!chartRef.current) return;
            if (document.fullscreenElement) void document.exitFullscreen();
            else void chartRef.current.requestFullscreen();
          }}
          className="grid size-7 place-items-center rounded text-[var(--muted)] hover:bg-[var(--elevated)] hover:text-[var(--foreground)]"
        ><Maximize2 size={14} /></button>
      </div>
      <div className="h-[300px] w-full sm:h-[440px]">
        <svg role="img" aria-label={`${timeframe} demo candlestick chart`} viewBox={`${viewX} 0 ${viewWidth} ${chartHeight}`} preserveAspectRatio="none" className="h-full w-full">
          <rect x="0" y="0" width={chartWidth} height={chartHeight} fill="var(--card)" />
          {[0, 1, 2, 3, 4, 5].map((index) => {
            const y = plotTop + index * ((plotBottom - plotTop) / 5);
            const price = maxPrice - index * ((maxPrice - minPrice) / 5);
            return <g key={index}>
              <line x1={plotLeft} x2={chartWidth} y1={y} y2={y} stroke="var(--border)" strokeWidth="1" strokeDasharray="3 4" />
              <text x="659" y={y + 3} fill="var(--muted)" fontSize="10">{formatPrice(price, marketPrice)}</text>
            </g>;
          })}
          {[0, 1, 2, 3, 4].map((index) => {
            const x = plotLeft + index * ((plotRight - plotLeft) / 4);
            return <line key={index} x1={x} x2={x} y1={plotTop} y2={plotBottom} stroke="var(--border)" strokeWidth="1" strokeDasharray="3 4" />;
          })}
          {candles.map((candle, index) => {
            const x = plotLeft + gap * index + gap / 2;
            const up = candle.close >= candle.open;
            const color = up ? "var(--positive)" : "var(--negative)";
            const top = priceY(Math.max(candle.open, candle.close));
            const bottom = priceY(Math.min(candle.open, candle.close));
            return <g key={index} aria-hidden="true">
              <line x1={x} x2={x} y1={priceY(candle.high)} y2={priceY(candle.low)} stroke={color} strokeWidth="1" />
              <rect x={x - candleWidth / 2} y={top} width={candleWidth} height={Math.max(2, bottom - top)} fill={color} />
            </g>;
          })}
          <line x1={plotLeft} x2={chartWidth} y1={priceY(candles[candles.length - 1].close)} y2={priceY(candles[candles.length - 1].close)} stroke="var(--accent)" strokeWidth="1" strokeDasharray="4 3" />
          <text x="659" y={priceY(candles[candles.length - 1].close) - 5} fill="var(--accent)" fontSize="10">{formatPrice(candles[candles.length - 1].close, marketPrice)}</text>
          {labels.map((label, index) => <text key={label} x={plotLeft + index * ((plotRight - plotLeft) / 4)} y="354" fill="var(--muted)" fontSize="10">{label}</text>)}
        </svg>
      </div>
    </div>
  );
}

function formatPrice(price: number, marketPrice: number) {
  const maximumFractionDigits = marketPrice < 0.01 ? 7 : marketPrice < 1 ? 5 : marketPrice < 10 ? 4 : 2;
  return price.toLocaleString("en-US", { maximumFractionDigits });
}
