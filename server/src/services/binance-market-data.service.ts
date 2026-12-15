import { env } from "../config/env.js";

export const MARKET_SYMBOLS = ["BTCUSDT", "ETHUSDT", "BNBUSDT", "SOLUSDT", "XRPUSDT"] as const;
export const MARKET_INTERVALS = ["1m", "5m", "15m", "1h", "4h"] as const;
export type MarketSymbol = typeof MARKET_SYMBOLS[number];
export type MarketInterval = typeof MARKET_INTERVALS[number];

const REST_BASE = "https://api.binance.com";
const REST_FALLBACK_BASE = "https://data-api.binance.vision";
const STREAM_BASE = "wss://data-stream.binance.vision:443";
const assetInfo: Record<MarketSymbol, { baseAsset: string; name: string }> = {
  BTCUSDT: { baseAsset: "BTC", name: "Bitcoin" },
  ETHUSDT: { baseAsset: "ETH", name: "Ethereum" },
  BNBUSDT: { baseAsset: "BNB", name: "BNB" },
  SOLUSDT: { baseAsset: "SOL", name: "Solana" },
  XRPUSDT: { baseAsset: "XRP", name: "XRP" },
};

export type MarketTicker = {
  symbol: MarketSymbol;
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

export type BinanceExchangeInfo = {
  timezone: string;
  serverTime: number;
  rateLimits: Array<{ rateLimitType: string; interval: string; intervalNum: number; limit: number }>;
  symbols: Array<{ symbol: MarketSymbol; status: string; baseAsset: string; quoteAsset: string; isSpotTradingAllowed: boolean }>;
};

export type Candle = { openTime: number; open: string; high: string; low: string; close: string; volume: string; closeTime: number };
type SocketLike = {
  addEventListener(type: "message", listener: (event: { data: string }) => void): void;
  addEventListener(type: "open" | "error" | "close", listener: (event: Event) => void): void;
  close(code?: number, reason?: string): void;
};
type SocketConstructor = new (url: string) => SocketLike;
type BinanceTickerEvent = { e: string; E: number; s: string; c: string; P: string; h: string; l: string; q: string };
type CacheValue<T> = { value: T; expiresAt: number };

export class BinanceMarketDataService {
  private readonly cache = new Map<string, CacheValue<unknown>>();
  private readonly wsTickers = new Map<MarketSymbol, MarketTicker>();
  private readonly exchangeSymbols = new Map<MarketSymbol, BinanceExchangeInfo["symbols"][number]>();
  private readonly listeners = new Set<(event: { type: "status" | "ticker" | "candle"; data: unknown }) => void>();
  private socket: SocketLike | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | undefined;
  private watchdog: ReturnType<typeof setInterval> | undefined;
  private reconnectAttempt = 0;
  private reconnectCount = 0;
  private lastMessageAt: number | null = null;
  private connected = false;
  private started = false;
  private cooldownUntil = 0;
  private rateLimitStrikes = 0;
  private consecutiveRestFailures = 0;

  start() {
    if (this.started || !env.LIVE_MARKET_DATA_ENABLED) return;
    this.started = true;
    void this.getExchangeInfo().catch(() => undefined);
    this.connect();
    this.watchdog = setInterval(() => {
      if (this.connected && this.lastMessageAt && Date.now() - this.lastMessageAt > 30_000) {
        this.socket?.close(4000, "Market stream heartbeat timeout");
      }
    }, 5_000);
    this.watchdog.unref?.();
  }

  stop() {
    this.started = false;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    if (this.watchdog) clearInterval(this.watchdog);
    this.socket?.close(1000, "Service stopping");
    this.socket = null;
    this.connected = false;
  }

  status() {
    const receiving = this.connected && this.lastMessageAt !== null && Date.now() - this.lastMessageAt < 30_000;
    return {
      provider: "Binance Spot public market data",
      status: receiving ? "LIVE" as const : "DATA_UNAVAILABLE" as const,
      websocketConnected: this.connected,
      lastMessageAt: this.lastMessageAt ? new Date(this.lastMessageAt).toISOString() : null,
      reconnectCount: this.reconnectCount,
      exchangeInfoVerified: this.exchangeSymbols.size === MARKET_SYMBOLS.length,
      message: receiving ? "Receiving public Spot market stream updates." : "Binance market stream is not supplying fresh updates.",
    };
  }

  subscribe(listener: (event: { type: "status" | "ticker" | "candle"; data: unknown }) => void) {
    this.listeners.add(listener);
    listener({ type: "status", data: this.status() });
    for (const ticker of this.wsTickers.values()) listener({ type: "ticker", data: ticker });
    return () => this.listeners.delete(listener);
  }

  async getMarkets(): Promise<MarketTicker[]> {
    if (!env.LIVE_MARKET_DATA_ENABLED) throw new MarketDataUnavailableError("LIVE_MARKET_DATA_DISABLED", "Live market data is disabled by server configuration.");
    const exchangeInfo = await this.getExchangeInfo();
    const exchangeSymbols = new Map(exchangeInfo.symbols.map((item) => [item.symbol, item]));
    const unsupported = MARKET_SYMBOLS.filter((symbol) => !exchangeSymbols.has(symbol));
    if (unsupported.length) throw new MarketDataUnavailableError("MARKET_NOT_LISTED", `Binance exchangeInfo does not list required markets: ${unsupported.join(", ")}.`);
    const responses = await Promise.all(MARKET_SYMBOLS.map((symbol) =>
      this.cachedFetch<Record<string, unknown>>(`ticker24:${symbol}`, 3_000, `/api/v3/ticker/24hr?symbol=${symbol}`),
    ));
    const restTickers = new Map<MarketSymbol, MarketTicker>();
    for (const item of responses) {
      if (!isMarketSymbol(item.symbol)) continue;
      const ticker = makeTicker(item.symbol, item.lastPrice, item.priceChangePercent, item.highPrice, item.lowPrice, item.quoteVolume, Date.now(), "REST", exchangeSymbols.get(item.symbol));
      if (ticker) restTickers.set(ticker.symbol, ticker);
    }
    const markets = MARKET_SYMBOLS.map((symbol) => {
      const ws = this.wsTickers.get(symbol);
      if (ws && Date.now() - ws.eventTime < 30_000) {
        const metadata = exchangeSymbols.get(symbol);
        return { ...ws, exchangeStatus: metadata?.status ?? "UNKNOWN", spotTradingAllowed: metadata?.isSpotTradingAllowed ?? false };
      }
      const rest = restTickers.get(symbol);
      if (!rest) throw new MarketDataUnavailableError("INCOMPLETE_PROVIDER_RESPONSE", `Binance did not return a fresh ${symbol} ticker.`);
      return rest;
    });
    this.consecutiveRestFailures = 0;
    return markets;
  }

  async getExchangeInfo(): Promise<BinanceExchangeInfo> {
    if (!env.LIVE_MARKET_DATA_ENABLED) throw new MarketDataUnavailableError("LIVE_MARKET_DATA_DISABLED", "Live market data is disabled by server configuration.");
    const raw = await this.cachedFetch<Record<string, unknown>>("exchange-info", 300_000, "/api/v3/exchangeInfo");
    if (!Array.isArray(raw.symbols) || !Array.isArray(raw.rateLimits) || typeof raw.timezone !== "string" || !Number.isFinite(Number(raw.serverTime))) {
      throw new MarketDataUnavailableError("INVALID_EXCHANGE_INFO", "Binance returned an invalid exchangeInfo response.");
    }
    const symbols = raw.symbols.flatMap((value) => {
      if (!value || typeof value !== "object") return [];
      const item = value as Record<string, unknown>;
      if (!isMarketSymbol(item.symbol) || typeof item.status !== "string" || typeof item.baseAsset !== "string" || typeof item.quoteAsset !== "string") return [];
      return [{ symbol: item.symbol, status: item.status, baseAsset: item.baseAsset, quoteAsset: item.quoteAsset, isSpotTradingAllowed: item.isSpotTradingAllowed === true }];
    });
    const rateLimits = raw.rateLimits.flatMap((value) => {
      if (!value || typeof value !== "object") return [];
      const item = value as Record<string, unknown>;
      if (typeof item.rateLimitType !== "string" || typeof item.interval !== "string" || !Number.isInteger(Number(item.intervalNum)) || !Number.isInteger(Number(item.limit))) return [];
      return [{ rateLimitType: item.rateLimitType, interval: item.interval, intervalNum: Number(item.intervalNum), limit: Number(item.limit) }];
    });
    if (!symbols.length || !rateLimits.length) throw new MarketDataUnavailableError("INVALID_EXCHANGE_INFO", "Binance exchangeInfo did not include usable symbols and rate limits.");
    this.exchangeSymbols.clear();
    for (const symbol of symbols) this.exchangeSymbols.set(symbol.symbol, symbol);
    return { timezone: raw.timezone, serverTime: Number(raw.serverTime), rateLimits, symbols };
  }

  async getCandles(symbol: MarketSymbol, interval: MarketInterval, limit = 100): Promise<Candle[]> {
    if (!env.LIVE_MARKET_DATA_ENABLED) throw new MarketDataUnavailableError("LIVE_MARKET_DATA_DISABLED", "Live market data is disabled by server configuration.");
    const boundedLimit = Math.min(500, Math.max(20, limit));
    const path = `/api/v3/klines?symbol=${symbol}&interval=${interval}&limit=${boundedLimit}`;
    const rows = await this.cachedFetch<unknown[]>(`klines:${symbol}:${interval}:${boundedLimit}`, 3_000, path);
    if (!Array.isArray(rows)) throw new MarketDataUnavailableError("INVALID_PROVIDER_RESPONSE", "Binance returned invalid candlestick data.");
    const candles: Candle[] = [];
    for (const row of rows) {
      if (!Array.isArray(row) || row.length < 7 || ![0, 6].every((index) => Number.isFinite(Number(row[index]))) || ![1, 2, 3, 4, 5].every((index) => isPositiveNumber(row[index]))) {
        throw new MarketDataUnavailableError("INVALID_PROVIDER_RESPONSE", "Binance returned malformed candlestick data.");
      }
      candles.push({ openTime: Number(row[0]), open: String(row[1]), high: String(row[2]), low: String(row[3]), close: String(row[4]), volume: String(row[5]), closeTime: Number(row[6]) });
    }
    return candles;
  }

  private async cachedFetch<T>(key: string, ttl: number, path: string): Promise<T> {
    const cached = this.cache.get(key);
    if (cached && cached.expiresAt > Date.now()) return cached.value as T;
    if (Date.now() < this.cooldownUntil) {
      throw new MarketDataUnavailableError("BINANCE_RATE_LIMITED", "Market provider rate limit cooldown is active. Retry shortly.");
    }
    let lastMessage = "Binance REST market data is temporarily unavailable.";
    let lastStatus = 0;
    for (const base of [REST_BASE, REST_FALLBACK_BASE]) {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const response = await fetch(`${base}${path}`, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(8_000), cache: "no-store" });
          if (response.status === 429 || response.status === 418) {
            const retryAfter = Number(response.headers.get("retry-after"));
            const delay = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : Math.min(300_000, 1_000 * 2 ** this.rateLimitStrikes);
            this.rateLimitStrikes++;
            this.cooldownUntil = Date.now() + Math.min(delay, 300_000);
            throw new MarketDataUnavailableError("BINANCE_RATE_LIMITED", `Binance rate limited the market request (HTTP ${response.status}); retry backoff is active.`);
          }
          if (!response.ok) {
            lastStatus = response.status;
            lastMessage = response.status === 451
              ? "Binance market data is unavailable from this server region (HTTP 451)."
              : `Binance market endpoint returned HTTP ${response.status}.`;
            // A second public Binance REST host may serve the same public market endpoint.
            if (response.status >= 500 || response.status === 403 || response.status === 451) break;
            throw new MarketDataUnavailableError("BINANCE_HTTP_ERROR", lastMessage);
          }
          const value = await response.json() as T;
          this.cache.set(key, { value, expiresAt: Date.now() + ttl });
          this.rateLimitStrikes = 0;
          this.consecutiveRestFailures = 0;
          return value;
        } catch (error) {
          if (error instanceof MarketDataUnavailableError) {
            if (error.code === "BINANCE_RATE_LIMITED" || error.code === "BINANCE_HTTP_ERROR") throw error;
            lastMessage = error.message;
          } else {
            this.consecutiveRestFailures++;
            lastMessage = error instanceof Error && error.name === "TimeoutError"
              ? "Binance REST request timed out."
              : "Could not reach Binance public REST market data.";
          }
          if (attempt < 1) await sleep(300 * 2 ** attempt + Math.floor(Math.random() * 200));
        }
      }
    }
    const code = lastStatus === 451 ? "BINANCE_REGION_UNAVAILABLE" : "BINANCE_UNAVAILABLE";
    throw new MarketDataUnavailableError(code, `${lastMessage} Tried Binance public REST endpoints.`);
  }

  private connect() {
    if (!this.started || !env.LIVE_MARKET_DATA_ENABLED) return;
    const WebSocketCtor = (globalThis as typeof globalThis & { WebSocket?: SocketConstructor }).WebSocket;
    if (!WebSocketCtor) {
      this.connected = false;
      this.emit("status", this.status());
      this.scheduleReconnect();
      return;
    }
    const streams = MARKET_SYMBOLS.flatMap((symbol) => [
      `${symbol.toLowerCase()}@ticker`,
      ...MARKET_INTERVALS.map((interval) => `${symbol.toLowerCase()}@kline_${interval}`),
    ]).join("/");
    try {
      const socket = new WebSocketCtor(`${STREAM_BASE}/stream?streams=${streams}`);
      this.socket = socket;
      socket.addEventListener("open", () => {
        this.connected = true;
        this.reconnectAttempt = 0;
        this.emit("status", this.status());
      });
      socket.addEventListener("message", (event) => this.onMessage(String(event.data)));
      socket.addEventListener("error", () => {
        this.connected = false;
        this.emit("status", this.status());
      });
      socket.addEventListener("close", () => {
        this.connected = false;
        this.socket = null;
        this.emit("status", this.status());
        this.scheduleReconnect();
      });
    } catch {
      this.connected = false;
      this.emit("status", this.status());
      this.scheduleReconnect();
    }
  }

  private onMessage(raw: string) {
    try {
      const envelope = JSON.parse(raw) as { data?: BinanceTickerEvent };
      const event = envelope.data;
      if (!event || !isMarketSymbol(event.s)) return;
      if (event.e === "kline") {
        const klineEvent = event as unknown as { E: number; s: string; k: { t: number; T: number; i: string; o: string; h: string; l: string; c: string; v: string } };
        if (!(MARKET_INTERVALS as readonly string[]).includes(klineEvent.k?.i)) return;
        const values = [klineEvent.k.o, klineEvent.k.h, klineEvent.k.l, klineEvent.k.c, klineEvent.k.v].map(Number);
        if (!values.every(Number.isFinite) || values.slice(0, 4).some((value) => value <= 0) || values[4] < 0) return;
        this.connected = true;
        this.lastMessageAt = Date.now();
        this.emit("candle", { symbol: klineEvent.s, interval: klineEvent.k.i, candle: { openTime: klineEvent.k.t, closeTime: klineEvent.k.T, open: klineEvent.k.o, high: klineEvent.k.h, low: klineEvent.k.l, close: klineEvent.k.c, volume: klineEvent.k.v }, eventTime: klineEvent.E });
        return;
      }
      if (event.e !== "24hrTicker") return;
      const ticker = makeTicker(event.s, event.c, event.P, event.h, event.l, event.q, Number.isFinite(event.E) ? event.E : Date.now(), "WEBSOCKET", this.exchangeSymbols.get(event.s));
      if (!ticker) return;
      this.connected = true;
      this.lastMessageAt = Date.now();
      this.wsTickers.set(ticker.symbol, ticker);
      this.emit("ticker", ticker);
      this.emit("status", this.status());
    } catch {
      // Ignore malformed provider frames; valid market data remains the only data emitted.
    }
  }

  private scheduleReconnect() {
    if (!this.started || this.reconnectTimer) return;
    this.reconnectCount++;
    const base = Math.min(60_000, 1_000 * 2 ** Math.min(this.reconnectAttempt, 6));
    this.reconnectAttempt++;
    const delay = base + Math.floor(Math.random() * Math.min(1_000, base / 4));
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = undefined;
      this.connect();
    }, delay);
    this.reconnectTimer.unref?.();
  }

  private emit(type: "status" | "ticker" | "candle", data: unknown) {
    for (const listener of this.listeners) listener({ type, data });
  }
}

export class MarketDataUnavailableError extends Error {
  constructor(public readonly code: string, message: string) { super(message); this.name = "MarketDataUnavailableError"; }
}

export const binanceMarketData = new BinanceMarketDataService();

function isMarketSymbol(value: unknown): value is MarketSymbol {
  return typeof value === "string" && (MARKET_SYMBOLS as readonly string[]).includes(value);
}

function isPositiveNumber(value: unknown) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0;
}

function makeTicker(symbol: MarketSymbol, price: unknown, change: unknown, high: unknown, low: unknown, volume: unknown, eventTime: number, source: MarketTicker["source"], exchangeInfo?: BinanceExchangeInfo["symbols"][number]): MarketTicker | null {
  const changeNumber = Number(change);
  if (![price, high, low, volume].every(isPositiveNumber) || !Number.isFinite(changeNumber)) return null;
  return { symbol, ...assetInfo[symbol], price: String(price), priceChangePercent: changeNumber, highPrice: String(high), lowPrice: String(low), quoteVolume: String(volume), eventTime, source, exchangeStatus: exchangeInfo?.status ?? "UNKNOWN", spotTradingAllowed: exchangeInfo?.isSpotTradingAllowed ?? false };
}

function sleep(milliseconds: number) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}
