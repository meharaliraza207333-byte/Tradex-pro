import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { asyncHandler } from "../utils/http.js";
import { binanceMarketData, MARKET_INTERVALS, MARKET_SYMBOLS, MarketDataUnavailableError, type MarketInterval, type MarketSymbol } from "../services/binance-market-data.service.js";

const router = Router();
const marketReadLimiter = rateLimit({ windowMs: 60_000, limit: 60, standardHeaders: "draft-8", legacyHeaders: false });
router.use(marketReadLimiter);

router.get("/health", (_request, response) => {
  const status = binanceMarketData.status();
  response.status(status.status === "LIVE" ? 200 : 503).json({ success: status.status === "LIVE", data: status, requestId: response.locals.requestId });
});

router.get("/exchange-info", asyncHandler(async (_request, response) => {
  try {
    const info = await binanceMarketData.getExchangeInfo();
    response.json({
      success: true,
      data: {
        status: "LIVE",
        timezone: info.timezone,
        serverTime: info.serverTime,
        rateLimits: info.rateLimits,
        symbols: info.symbols,
        source: "Binance Spot /api/v3/exchangeInfo",
      },
      requestId: response.locals.requestId,
    });
  } catch (error) {
    if (error instanceof MarketDataUnavailableError) {
      response.status(503).json({ success: false, message: error.message, code: error.code, data: { status: "DATA_UNAVAILABLE" }, requestId: response.locals.requestId });
      return;
    }
    throw error;
  }
}));

router.get("/stream", (request, response) => {
  response.status(200);
  response.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  response.setHeader("Cache-Control", "no-cache, no-transform");
  response.setHeader("Connection", "keep-alive");
  response.setHeader("X-Accel-Buffering", "no");
  response.flushHeaders();

  const send = (event: string, data: unknown) => {
    if (!response.writableEnded) response.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };
  const unsubscribe = binanceMarketData.subscribe(({ type, data }) => send(type, data));
  const heartbeat = setInterval(() => send("heartbeat", { at: new Date().toISOString(), ...binanceMarketData.status() }), 10_000);
  heartbeat.unref?.();
  request.on("close", () => {
    clearInterval(heartbeat);
    unsubscribe();
  });
});

router.get("/", asyncHandler(async (_request, response) => {
  try {
    const markets = await binanceMarketData.getMarkets();
    response.json({ success: true, data: { status: "LIVE", source: "Binance Spot", markets, updatedAt: new Date().toISOString() }, requestId: response.locals.requestId });
  } catch (error) {
    if (error instanceof MarketDataUnavailableError) {
      response.status(503).json({ success: false, message: error.message, code: error.code, data: { status: "DATA_UNAVAILABLE" }, requestId: response.locals.requestId });
      return;
    }
    throw error;
  }
}));

router.get("/:symbol/candles", asyncHandler(async (request, response) => {
  const rawSymbol = request.params.symbol;
  const symbol = (Array.isArray(rawSymbol) ? rawSymbol[0] ?? "" : rawSymbol).toUpperCase();
  const interval = request.query.interval;
  const limitValue = request.query.limit === undefined ? 100 : Number(request.query.limit);
  if (!(MARKET_SYMBOLS as readonly string[]).includes(symbol)) {
    response.status(400).json({ success: false, message: "Unsupported Binance Spot market symbol.", code: "INVALID_MARKET_SYMBOL", requestId: response.locals.requestId });
    return;
  }
  if (typeof interval !== "string" || !(MARKET_INTERVALS as readonly string[]).includes(interval)) {
    response.status(400).json({ success: false, message: `Interval must be one of ${MARKET_INTERVALS.join(", ")}.`, code: "INVALID_CANDLE_INTERVAL", requestId: response.locals.requestId });
    return;
  }
  if (!Number.isInteger(limitValue) || limitValue < 20 || limitValue > 500) {
    response.status(400).json({ success: false, message: "Candle limit must be an integer between 20 and 500.", code: "INVALID_CANDLE_LIMIT", requestId: response.locals.requestId });
    return;
  }
  try {
    const candles = await binanceMarketData.getCandles(symbol as MarketSymbol, interval as MarketInterval, limitValue);
    response.json({ success: true, data: { status: "LIVE", source: "Binance Spot", symbol, interval, candles, updatedAt: new Date().toISOString() }, requestId: response.locals.requestId });
  } catch (error) {
    if (error instanceof MarketDataUnavailableError) {
      response.status(503).json({ success: false, message: error.message, code: error.code, data: { status: "DATA_UNAVAILABLE" }, requestId: response.locals.requestId });
      return;
    }
    throw error;
  }
}));

router.get("/:symbol", asyncHandler(async (request, response) => {
  const rawSymbol = request.params.symbol;
  const symbol = (Array.isArray(rawSymbol) ? rawSymbol[0] ?? "" : rawSymbol).toUpperCase();
  if (!(MARKET_SYMBOLS as readonly string[]).includes(symbol)) {
    response.status(400).json({ success: false, message: "Unsupported Binance Spot market symbol.", code: "INVALID_MARKET_SYMBOL", requestId: response.locals.requestId });
    return;
  }
  try {
    const market = (await binanceMarketData.getMarkets()).find((item) => item.symbol === symbol);
    response.json({ success: true, data: { status: "LIVE", market }, requestId: response.locals.requestId });
  } catch (error) {
    if (error instanceof MarketDataUnavailableError) {
      response.status(503).json({ success: false, message: error.message, code: error.code, data: { status: "DATA_UNAVAILABLE" }, requestId: response.locals.requestId });
      return;
    }
    throw error;
  }
}));

export { router as marketRouter };
