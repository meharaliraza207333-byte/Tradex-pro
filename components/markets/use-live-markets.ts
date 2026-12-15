"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type LiveMarket = {
  symbol: "BTCUSDT" | "ETHUSDT" | "BNBUSDT" | "SOLUSDT" | "XRPUSDT";
  baseAsset: string;
  name: string;
  price: string;
  priceChangePercent: number;
  highPrice: string;
  lowPrice: string;
  quoteVolume: string;
  eventTime: number;
  source: "REST" | "WEBSOCKET";
  exchangeStatus: string;
  spotTradingAllowed: boolean;
};

export type MarketHealth = "CONNECTING" | "LIVE" | "DATA_UNAVAILABLE";
export type LiveCandle = { openTime: number; open: string; high: string; low: string; close: string; volume: string; closeTime: number };
type StreamStatus = { status?: string; websocketConnected?: boolean };
const api = "/api/v1/markets";

export function useLiveMarkets() {
  const [markets, setMarkets] = useState<LiveMarket[]>([]);
  const [health, setHealth] = useState<MarketHealth>("CONNECTING");
  const [error, setError] = useState("");
  const [candleUpdates, setCandleUpdates] = useState<Record<string, LiveCandle>>({});
  const [streamLive, setStreamLive] = useState(false);
  const wsConnected = useRef(false);

  const refresh = useCallback(async () => {
    try {
      const response = await fetch(api, { cache: "no-store" });
      const result = await response.json() as { success?: boolean; data?: { markets?: LiveMarket[] }; message?: string };
      if (!response.ok || !result.success || !Array.isArray(result.data?.markets) || !result.data.markets.length) {
        throw new Error(result.message || "Binance market data is currently unavailable.");
      }
      setMarkets(result.data.markets);
      setHealth("LIVE");
      setError("");
    } catch (cause) {
      setMarkets([]);
      setHealth("DATA_UNAVAILABLE");
      setError(cause instanceof Error ? cause.message : "Could not load live Binance market data.");
    }
  }, []);

  useEffect(() => {
    let alive = true;
    const initialFetch = setTimeout(() => { if (alive) void refresh(); }, 0);
    const stream = new EventSource(`${api}/stream`);
    stream.addEventListener("status", (event) => {
      const status = JSON.parse((event as MessageEvent<string>).data) as StreamStatus;
      wsConnected.current = status.websocketConnected === true;
      setStreamLive(status.status === "LIVE");
    });
    stream.addEventListener("ticker", (event) => {
      const ticker = JSON.parse((event as MessageEvent<string>).data) as LiveMarket;
      if (!ticker?.symbol || !Number.isFinite(Number(ticker.price))) return;
      setMarkets((current) => {
        const next = current.filter((market) => market.symbol !== ticker.symbol);
        next.push({ ...ticker, source: "WEBSOCKET" });
        return next.sort((a, b) => ["BTCUSDT", "ETHUSDT", "BNBUSDT", "SOLUSDT", "XRPUSDT"].indexOf(a.symbol) - ["BTCUSDT", "ETHUSDT", "BNBUSDT", "SOLUSDT", "XRPUSDT"].indexOf(b.symbol));
      });
      setHealth("LIVE");
      setError("");
      setStreamLive(true);
    });
    stream.addEventListener("candle", (event) => {
      const update = JSON.parse((event as MessageEvent<string>).data) as { symbol?: string; interval?: string; candle?: LiveCandle };
      if (!update.symbol || !update.interval || !update.candle) return;
      setCandleUpdates((current) => ({ ...current, [`${update.symbol}:${update.interval}`]: update.candle! }));
      setHealth("LIVE");
      setError("");
    });
    stream.addEventListener("heartbeat", (event) => {
      const status = JSON.parse((event as MessageEvent<string>).data) as StreamStatus;
      wsConnected.current = status.websocketConnected === true;
      setStreamLive(status.status === "LIVE");
    });
    stream.onerror = () => { wsConnected.current = false; setStreamLive(false); };
    const poll = setInterval(() => {
      if (alive && !wsConnected.current) void refresh();
    }, 5_000);
    return () => {
      alive = false;
      clearTimeout(initialFetch);
      clearInterval(poll);
      stream.close();
    };
  }, [refresh]);

  return { markets, health, error, refresh, candleUpdates, streamLive };
}
