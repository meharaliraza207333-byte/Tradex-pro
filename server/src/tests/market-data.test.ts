import assert from "node:assert/strict";
import { test } from "node:test";

process.env.NODE_ENV = "test";
process.env.DATABASE_URL ??= "postgresql://tradex:test@localhost:5432/tradex_test?schema=public";
process.env.WEB_ORIGINS ??= "http://localhost:3000";
process.env.ACCESS_TOKEN_SECRET ??= "test-access-token-secret-at-least-32-characters";
process.env.REFRESH_TOKEN_SECRET ??= "test-refresh-token-secret-at-least-32-characters";
process.env.CSRF_SECRET ??= "test-csrf-token-secret-at-least-32-characters";
process.env.EMAIL_HOST = "";
process.env.EMAIL_USER = "";
process.env.EMAIL_PASSWORD = "";
process.env.LIVE_MARKET_DATA_ENABLED = "true";

const { BinanceMarketDataService, MarketDataUnavailableError } = await import("../services/binance-market-data.service.js");

test("market service maps live 24-hour provider fields and caches the REST response", async () => {
  const binanceMarketData = new BinanceMarketDataService();
  const originalFetch = globalThis.fetch;
  let calls = 0;
  const requestUrls: URL[] = [];
  globalThis.fetch = async (input) => {
    calls++;
    const url = new URL(String(input));
    requestUrls.push(url);
    if (url.pathname.endsWith("/exchangeInfo")) {
      return new Response(JSON.stringify({
        timezone: "UTC", serverTime: 1_700_000_000_000,
        rateLimits: [{ rateLimitType: "REQUEST_WEIGHT", interval: "MINUTE", intervalNum: 1, limit: 6000 }],
        symbols: ["BTCUSDT", "ETHUSDT", "BNBUSDT", "SOLUSDT", "XRPUSDT"].map((symbol) => ({ symbol, status: "TRADING", baseAsset: symbol.slice(0, -4), quoteAsset: "USDT", isSpotTradingAllowed: true })),
      }), { status: 200, headers: { "content-type": "application/json" } });
    }
    const symbol = url.searchParams.get("symbol");
    return new Response(JSON.stringify({
      symbol, lastPrice: "123.45", priceChangePercent: "1.25", highPrice: "130", lowPrice: "120", quoteVolume: "99999",
    }), { status: 200, headers: { "content-type": "application/json" } });
  };
  try {
    const first = await binanceMarketData.getMarkets();
    const second = await binanceMarketData.getMarkets();
    const exchangeInfo = await binanceMarketData.getExchangeInfo();
    assert.equal(first.length, 5);
    assert.deepEqual(first.map((market) => market.symbol), ["BTCUSDT", "ETHUSDT", "BNBUSDT", "SOLUSDT", "XRPUSDT"]);
    assert.equal(first[0].price, "123.45");
    assert.equal(first[0].priceChangePercent, 1.25);
    assert.equal(first[0].quoteVolume, "99999");
    assert.equal(first[0].source, "REST");
    assert.equal(second[0].price, "123.45");
    assert.equal(first[0].exchangeStatus, "TRADING");
    assert.equal(first[0].spotTradingAllowed, true);
    assert.equal(exchangeInfo.rateLimits[0].limit, 6000);
    assert.ok(requestUrls.every((url) => url.origin === "https://api.binance.com"));
    assert.ok(requestUrls.some((url) => url.pathname === "/api/v3/exchangeInfo"));
    assert.equal(calls, 6, "exchange metadata and per-symbol tickers are cached between batches");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("market service maps real kline rows into chart candles", async () => {
  const binanceMarketData = new BinanceMarketDataService();
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify([[
    1_700_000_000_000, "100", "110", "95", "105", "12.5", 1_700_000_059_999,
  ]]), { status: 200, headers: { "content-type": "application/json" } });
  try {
    const candles = await binanceMarketData.getCandles("BTCUSDT", "1m", 20);
    assert.equal(candles.length, 1);
    assert.equal(candles[0].open, "100");
    assert.equal(candles[0].high, "110");
    assert.equal(candles[0].close, "105");
    assert.equal(candles[0].volume, "12.5");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("market service honors Binance rate-limit cooldown without serving stale data", async () => {
  const binanceMarketData = new BinanceMarketDataService();
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    return new Response(JSON.stringify({ code: -1003, msg: "Too many requests" }), { status: 429, headers: { "retry-after": "30" } });
  };
  try {
    await assert.rejects(binanceMarketData.getMarkets(), (error: unknown) => error instanceof MarketDataUnavailableError && error.code === "BINANCE_RATE_LIMITED");
    const callsWhileCoolingDown = calls;
    await assert.rejects(binanceMarketData.getMarkets(), (error: unknown) => error instanceof MarketDataUnavailableError && error.code === "BINANCE_RATE_LIMITED");
    assert.equal(calls, callsWhileCoolingDown, "cooldown prevents additional provider requests before Retry-After expires");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("market service retries candle request against the public-data host when primary REST host is region blocked", async () => {
  const binanceMarketData = new BinanceMarketDataService();
  const originalFetch = globalThis.fetch;
  const requestedHosts: string[] = [];
  globalThis.fetch = async (input) => {
    const url = new URL(String(input));
    requestedHosts.push(url.host);
    if (url.host === "api.binance.com") return new Response("Unavailable in region", { status: 451 });
    return new Response(JSON.stringify([[1_700_000_000_000, "100", "110", "95", "105", "12.5", 1_700_000_059_999]]), { status: 200, headers: { "content-type": "application/json" } });
  };
  try {
    const candles = await binanceMarketData.getCandles("BTCUSDT", "1m", 20);
    assert.equal(candles.length, 1);
    assert.deepEqual(requestedHosts, ["api.binance.com", "data-api.binance.vision"]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
