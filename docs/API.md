# LiveMarketHub Backend API Reference

All endpoints live under `/api/*`, validated with `zod`, rate-limited (`120 req/min`), and never expose private secrets.

## Health & Provider Status
- `GET /api/health` — Returns service health and timestamp.
- `GET /api/providers/status` — Boolean configuration status for M-Pesa Daraja, Crypto Gateway, MT5 Bridge, Binance API, and Web Push.

## Markets
- `GET /api/markets/all` — Combined live Binance crypto quotes + FX reference quotes.
- `GET /api/markets/crypto` — `BTCUSDT`, `ETHUSDT`, `BNBUSDT`, `SOLUSDT`, `XRPUSDT` 24h ticker.
- `GET /api/markets/forex` — `EUR/USD`, `GBP/USD`, `USD/JPY`, `USD/CAD`, `AUD/USD`, `USD/CHF`, `EUR/GBP`.
- `GET /api/markets/klines?symbol=BTCUSDT&interval=1h&limit=80` — OHLCV candles (`15m`, `1h`, `4h`, `1d`).

## AI Rule-Based Signal Engine & Backtesting
- `GET /api/signals` (optional `?symbol=BTCUSDT`) — Returns `BUY`/`SELL`/`HOLD`, Entry, Stop Loss, Take Profit, confidence score, EMA 9/21, RSI 14, MACD, Bollinger Bands, ATR, support/resistance, and explanation.
- `GET /api/signals/backtest?symbol=BTCUSDT&interval=1h` — Runs historical simulation across 120 candles with 8 bps round-trip fees.

## M-Pesa Daraja Integration
- `POST /api/payments/mpesa/stk-push` — Validates Kenyan phone & integer minor-unit KES amount. Dispatches Daraja STK Push when credentials exist; otherwise logs `awaiting_provider` sandbox reference.
- `POST /api/payments/mpesa/callback` — Verifies `x-webhook-secret` via constant-time compare (`timingSafeEqual`).
- `POST /api/payments/mpesa/b2c` — Validates B2C withdrawal limits, 2FA flag, and server-side fee calculation.

## Cryptocurrency Payments
- `POST /api/payments/crypto/deposit-address` — Returns network-specific invoice reference, minimum deposit, confirmation threshold, and sandbox warning when custody credentials are unconfigured.
- `POST /api/payments/crypto/validate-withdrawal` — Strict address format validation per network (`TRC20`, `ERC20`, `BEP20`, `BTC`) and 2FA requirement.
- `POST /api/payments/crypto/webhook` — Verifies HMAC-SHA256 `x-signature` using `CRYPTO_GATEWAY_WEBHOOK_SECRET`.

## Broker Guard & Mobile Downloads
- `POST /api/trades/live-preflight` — Enforces explicit Live Mode confirmation AND server broker credential verification before any real-money trade.
- `GET /api/downloads/info` — PWA manifest metadata, Android APK/AAB Capacitor instructions, and iOS preparation steps.
