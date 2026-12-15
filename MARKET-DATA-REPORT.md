# Market Data Report — Binance Spot

TradeX Pro uses Binance public Spot REST at `https://api.binance.com` and the configured market-only WebSocket at `wss://data-stream.binance.vision:443`. Public market endpoints do not require Binance API credentials.

- `GET /api/v3/exchangeInfo` is cached for five minutes and verifies the requested pair metadata and reflects Binance's current rate limits.
- `GET /api/v3/ticker/24hr?symbol=...` provides live ticker/24-hour fields, cached briefly.
- `GET /api/v3/klines` provides candle history, cached briefly.
- WebSocket combined streams provide live ticker and 1m/5m/15m/1h/4h kline updates to the Express SSE endpoint.
- Express exposes `GET /api/v1/markets/exchange-info`, `/markets`, `/markets/:symbol/candles`, `/markets/stream` and `/markets/health`.

The backend validates the required pairs against exchangeInfo, checks ticker and candle response values, handles transient REST errors and Binance 429/418 cooldowns, and reconnects the upstream WebSocket with exponential backoff and jitter. Frontend surfaces display LIVE/CONNECTING/DATA UNAVAILABLE and do not fall back to mock market prices. Spot prices are informational and are never settlement evidence.

Validation in this workspace used mocked transport tests for exchange metadata, REST ticker mapping/cache, OHLCV mapping and rate-limit cooldown. Direct public Binance ticker/kline endpoints responded during the previous task, but the local Express service and upstream WebSocket were not runtime-tested here; `server/.env` is absent. Deploy the Express service on Node.js 22+ and set `LIVE_MARKET_DATA_ENABLED=true`, then check `/api/v1/markets/health` and `/api/v1/markets/exchange-info`. No database migration is required for this feed.
