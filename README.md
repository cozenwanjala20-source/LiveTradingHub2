# LiveMarketHub

Institutional AI-assisted Forex & Cryptocurrency trading, multi-currency digital wallets, double-entry immutable ledger, M-Pesa Daraja & crypto payment rails, installable PWA, and Capacitor Android/iOS-ready fintech platform.

## Architecture Overview

- **Frontend (`src/`)**: React 19, Vite, Tailwind CSS v4, Manrope / DM Sans / JetBrains Mono typography, responsive desktop sidebar & mobile thumb navigation.
- **Backend (`server.ts`)**: Node.js + Express with `helmet`, `express-rate-limit`, `zod` validation, live Binance spot/kline integration, FX reference API, transparent rule-based AI signal engine (`src/lib/indicators.ts`), historical backtester, and provider-ready M-Pesa Daraja / Crypto Gateway / MT5 / Binance endpoints.
- **Database & Security**:
  - Active persistence via **Firebase Firestore + Firebase Authentication** (`firebase-blueprint.json`, `firestore.rules`, `security_spec.md`).
  - Normalized **PostgreSQL / Supabase migration DDL** included at `database/migrations/001_initial_schema.sql` covering all 23 relational tables with minor-unit integer accounting and RLS.
- **PWA**: Configured with `vite-plugin-pwa`, Web App Manifest (`short_name: "MarketHub"`), custom brand PNG icons (192x192, 512x512, maskable 512x512, 180x180 Apple touch icon), offline indicator, and in-app install prompt.
- **Mobile Apps**: `capacitor.config.ts` prepared for signed Android APK/AAB and future iOS Xcode/TestFlight builds sharing the same backend and accounts.

## Local Development & Environment

Copy `.env.example` to `.env` and fill in provider credentials only when ready to enable sandbox/live integrations:

- **Safaricom Daraja (M-Pesa)**: `MPESA_ENV`, `MPESA_CONSUMER_KEY`, `MPESA_CONSUMER_SECRET`, `MPESA_SHORTCODE`, `MPESA_PASSKEY`, `MPESA_CALLBACK_URL`, `MPESA_WEBHOOK_SECRET`
- **Crypto Custody Gateway**: `CRYPTO_GATEWAY_PROVIDER`, `CRYPTO_GATEWAY_API_KEY`, `CRYPTO_GATEWAY_WEBHOOK_SECRET`
- **Forex MT5 Bridge**: `MT5_BRIDGE_URL`, `MT5_API_KEY`, `MT5_ACCOUNT_LOGIN`
- **Binance API**: `BINANCE_ENV`, `BINANCE_API_KEY`, `BINANCE_API_SECRET`

Never commit real credentials or expose server secrets in `VITE_*` variables.

### Google account sign-up

New accounts are created through Google sign-in. In Firebase Console, enable the
Google provider under **Authentication → Sign-in method** and add each app
hostname under **Authentication → Settings → Authorized domains** (for local
development, add `localhost`; do not include the port). Google sign-in uses a
popup when available and falls back to a redirect when the browser blocks it.

## Building Signed Android APK / Play Store AAB

```bash
npm run build
npm install @capacitor/core @capacitor/cli @capacitor/android @capacitor/ios
npx cap add android
npx cap sync android
npx cap open android
```

In Android Studio, use **Build -> Generate Signed Bundle / APK** with your production keystore to generate a direct-download `.apk` or Google Play `.aab`.

## Preparing iOS Build

On macOS with Xcode installed:

```bash
npx cap add ios
npx cap sync ios
npx cap open ios
```

## Compliance & Risk Safeguards

- Real-money wallet balances start strictly at zero and are never auto-credited from screenshots or unverified hashes.
- Live brokerage execution remains blocked until verified server-side MT5 or Binance credentials exist AND the user explicitly confirms Live Mode.
- Double-entry ledger records and admin audit logs are strictly append-only.
- Obtain applicable CMA / CBK / international licensing before holding customer funds or operating live brokerage services.
# LiveTradingHub2
