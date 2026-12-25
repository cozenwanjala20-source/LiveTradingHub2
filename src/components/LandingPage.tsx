import { useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Check,
  ChevronRight,
  Download,
  Lock,
  Moon,
  ShieldCheck,
  Smartphone,
  Sun,
  Wallet,
  X,
} from 'lucide-react';
import { Logo } from './Logo.tsx';
import { PWAInstallButton } from './PWAInstallButton.tsx';
import type { MarketQuote, SignalReport } from '../types/index.ts';
import { formatPrice } from '../types/index.ts';

interface LandingPageProps {
  forex: MarketQuote[];
  crypto: MarketQuote[];
  signals: SignalReport[];
  isSignedIn: boolean;
  authBusy: boolean;
  onEnterApp: () => void;
  onSignIn: () => void;
  isDark: boolean;
  onToggleTheme: () => void;
}

export function LandingPage({
  forex,
  crypto,
  signals,
  isSignedIn,
  authBusy,
  onEnterApp,
  onSignIn,
  isDark,
  onToggleTheme,
}: LandingPageProps) {
  const [marketTab, setMarketTab] = useState<'crypto' | 'forex'>('crypto');
  const [showApkGuide, setShowApkGuide] = useState(false);

  const visibleQuotes = marketTab === 'crypto' ? crypto : forex;
  const featuredSignals = signals.slice(0, 4);

  return (
    <div className="min-h-screen bg-[#F5F5F5] text-[#0F172A] transition-colors dark:bg-[#09090b] dark:text-zinc-50">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-md dark:border-zinc-800 dark:bg-zinc-950/95">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-6">
          <a href="#top" className="whitespace-nowrap shrink-0">
            <Logo />
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a href="#markets" className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0">
              Markets
            </a>
            <a href="#platform" className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0">
              Platform
            </a>
            <a href="#signals" className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0">
              Signals
            </a>
            <a href="#mobile" className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0">
              Mobile App
            </a>
            <a href="#security" className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0">
              Security
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleTheme}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={isSignedIn ? onEnterApp : onSignIn}
              disabled={!isSignedIn && authBusy}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-wait disabled:opacity-70"
            >
              {isSignedIn ? 'Open Terminal' : authBusy ? 'Connecting…' : 'Continue with Google'}
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section (Split layout on White Smoke with sharp skyline photo) */}
      <section id="top" className="border-b border-slate-200 bg-[#F5F5F5] dark:border-zinc-800 dark:bg-[#09090b]">
        <div className="mx-auto grid max-w-7xl items-stretch gap-10 px-6 py-16 lg:grid-cols-12 lg:py-24">
          <div className="flex flex-col justify-center lg:col-span-6">
            <div className="flex items-center gap-2">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
              </span>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-700 dark:text-blue-400">
                Markets connected
              </p>
            </div>
            <h1 className="mt-4 font-display text-4xl font-bold leading-[1.08] text-[#0F172A] dark:text-zinc-50 sm:text-5xl lg:text-[52px] font-balance">
              Institutional trading clarity for every market.
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
              Trade global Forex pairs and major cryptocurrencies with transparent technical signals, double-entry multi-currency wallets, and separated demo and live execution accounts.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={isSignedIn ? onEnterApp : onSignIn}
                disabled={!isSignedIn && authBusy}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-700 transition-colors cursor-pointer disabled:cursor-wait disabled:opacity-70"
              >
                <span>{isSignedIn ? 'Launch Dashboard' : authBusy ? 'Connecting to Google…' : 'Create account with Google'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <a
                href="#markets"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-medium text-[#0F172A] hover:bg-slate-100 transition-colors"
              >
                <span>Explore Live Prices</span>
                <ChevronRight className="w-4 h-4" />
              </a>
            </div>
            <p className="mt-6 text-xs text-slate-500">
              Start risk-free with $10,000 virtual demo capital · Real-money trading requires verified broker credentials
            </p>
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm lg:col-span-6">
            <img
              src="/src/assets/images/images.jpg"
              alt="Modern global financial district at twilight"
              referrerPolicy="no-referrer"
              className="h-full min-h-[280px] w-full object-cover object-center"
            />
          </div>
        </div>
      </section>

      {/* Full-Width Key Facts Strip */}
      <section className="border-b border-slate-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
        <div className="mx-auto grid max-w-7xl grid-cols-2 gap-6 px-6 py-7 lg:grid-cols-4">
          <div>
            <div className="font-mono text-2xl font-semibold text-[#0F172A] tabular-nums">12</div>
            <div className="mt-1 text-xs text-slate-600">7 Forex pairs · 5 Crypto pairs</div>
          </div>
          <div>
            <div className="font-mono text-2xl font-semibold text-[#0F172A] tabular-nums">5</div>
            <div className="mt-1 text-xs text-slate-600">KES, USD, USDT, BTC &amp; ETH wallets</div>
          </div>
          <div>
            <div className="font-mono text-2xl font-semibold text-[#0F172A] tabular-nums">6</div>
            <div className="mt-1 text-xs text-slate-600">Core rule-based technical indicators</div>
          </div>
          <div>
            <div className="font-mono text-2xl font-semibold text-[#0F172A] tabular-nums">2-Key</div>
            <div className="mt-1 text-xs text-slate-600">Immutable double-entry ledger</div>
          </div>
        </div>
      </section>

      {/* Live Markets Overview */}
      <section id="markets" className="mx-auto max-w-7xl px-6 py-20">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="font-display text-3xl font-bold text-[#0F172A] font-balance">Live market pricing</h2>
            <p className="mt-2 text-sm text-slate-600">
              Cryptocurrency quotes from Binance public market data · Spot FX reference rates for major pairs.
            </p>
          </div>
          <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-1">
            <button
              type="button"
              onClick={() => setMarketTab('crypto')}
              className={`rounded-md px-4 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                marketTab === 'crypto' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-[#0F172A]'
              }`}
            >
              Cryptocurrency
            </button>
            <button
              type="button"
              onClick={() => setMarketTab('forex')}
              className={`rounded-md px-4 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                marketTab === 'forex' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-[#0F172A]'
              }`}
            >
              Forex Pairs
            </button>
          </div>
        </div>

        <div className="mt-8 overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-[#FAFAFA] text-xs font-semibold text-slate-600">
                <th className="px-5 py-3.5">Instrument</th>
                <th className="px-5 py-3.5 text-right">Last Price</th>
                <th className="px-5 py-3.5 text-right">24h Change</th>
                <th className="px-5 py-3.5 text-right">24h Range</th>
                <th className="px-5 py-3.5 text-right">Source</th>
                <th className="px-5 py-3.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {visibleQuotes.map((q) => {
                const positive = q.change24hPct >= 0;
                return (
                  <tr key={q.symbol} className="hover:bg-slate-50 transition-colors">
                    <td className="px-5 py-3.5">
                      <div className="font-semibold text-[#0F172A]">{q.displaySymbol}</div>
                      <div className="text-xs text-slate-500">
                        {q.base} / {q.quote}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono font-medium text-[#0F172A] tabular-nums">
                      {formatPrice(q.price, q.decimals)}
                    </td>
                    <td className={`px-5 py-3.5 text-right font-mono font-medium tabular-nums ${positive ? 'text-emerald-700' : 'text-red-700'}`}>
                      {positive ? '+' : ''}
                      {q.change24hPct.toFixed(2)}%
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono text-xs text-slate-600 tabular-nums">
                      {formatPrice(q.low24h, q.decimals)} – {formatPrice(q.high24h, q.decimals)}
                    </td>
                    <td className="px-5 py-3.5 text-right text-xs text-slate-600">
                      {q.source === 'binance_live' ? 'Binance Spot' : q.source === 'frankfurter_fx' ? 'FX Reference' : 'Reference Rate'}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={isSignedIn ? onEnterApp : onSignIn}
                        disabled={!isSignedIn && authBusy}
                        className="text-xs font-semibold text-blue-600 hover:text-blue-700 transition-colors cursor-pointer disabled:cursor-wait disabled:opacity-70"
                      >
                        Trade
                      </button>
                    </td>
                  </tr>
                );
              })}
              {visibleQuotes.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-sm text-slate-500">
                    Loading live market feed...
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Platform Architecture Section */}
      <section id="platform" className="border-t border-slate-200 bg-white py-20 dark:border-zinc-800 dark:bg-zinc-950">
        <div className="mx-auto max-w-7xl px-6">
          <div className="max-w-2xl">
            <h2 className="font-display text-3xl font-bold text-[#0F172A] font-balance">Built for disciplined capital management</h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              Every balance, order, and payment request flows through explicit server validation, strict account separation, and immutable ledger entries.
            </p>
          </div>

          <div className="mt-12 grid gap-8 md:grid-cols-2 lg:grid-cols-4">
            <div className="border-t border-slate-300 pt-5">
              <BarChart3 className="w-5 h-5 text-blue-600" aria-hidden="true" />
              <h3 className="mt-4 font-display text-base font-semibold text-[#0F172A]">Dual Market Execution</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Separate MT5-compatible Forex bridge architecture and Binance API integration for digital assets.
              </p>
            </div>
            <div className="border-t border-slate-300 pt-5">
              <Wallet className="w-5 h-5 text-emerald-700" aria-hidden="true" />
              <h3 className="mt-4 font-display text-base font-semibold text-[#0F172A]">Double-Entry Wallet</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Integer minor-unit accounting across KES, USD, USDT, BTC, and ETH with demo capital fully isolated.
              </p>
            </div>
            <div className="border-t border-slate-300 pt-5">
              <Smartphone className="w-5 h-5 text-blue-600" aria-hidden="true" />
              <h3 className="mt-4 font-display text-base font-semibold text-[#0F172A]">M-Pesa &amp; Crypto Rails</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Daraja STK Push, B2C payouts, and multi-network crypto deposits verified strictly via server webhooks.
              </p>
            </div>
            <div className="border-t border-slate-300 pt-5">
              <Lock className="w-5 h-5 text-slate-800" aria-hidden="true" />
              <h3 className="mt-4 font-display text-base font-semibold text-[#0F172A]">Compliance Controls</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Role-based admin governance, audit logs, 2FA verification gates, and global trading pause switch.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Transparent AI Signal Preview */}
      <section id="signals" className="mx-auto max-w-7xl px-6 py-20">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="font-display text-3xl font-bold text-[#0F172A] font-balance">Transparent technical signals</h2>
            <p className="mt-2 max-w-xl text-sm text-slate-600">
              Calculated directly from EMA 9/21, RSI 14, MACD, Bollinger Bands, ATR volatility, and 30-period support and resistance levels.
            </p>
          </div>
          <button
            type="button"
            onClick={isSignedIn ? onEnterApp : onSignIn}
            disabled={!isSignedIn && authBusy}
            className="text-sm font-semibold text-blue-600 hover:text-blue-700 transition-colors cursor-pointer whitespace-nowrap disabled:cursor-wait disabled:opacity-70"
          >
            {isSignedIn ? 'View all signals & backtester' : 'Continue with Google to view signals'}
          </button>
        </div>

        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {featuredSignals.map((sig) => {
            const dec = sig.symbol.includes('JPY') ? 3 : sig.market === 'forex' ? 5 : sig.symbol === 'XRPUSDT' ? 4 : 2;
            const actionColor =
              sig.action === 'BUY' ? 'text-emerald-700' : sig.action === 'SELL' ? 'text-red-700' : 'text-amber-700';
            return (
              <div key={sig.symbol} className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-display text-base font-semibold text-[#0F172A]">{sig.displaySymbol}</span>
                  <span className={`font-mono text-xs font-bold ${actionColor}`}>{sig.action}</span>
                </div>
                <div className="mt-1 text-xs text-slate-500">
                  {sig.trend} trend · {sig.confidence}% rule alignment
                </div>
                <div className="mt-4 space-y-1.5 border-t border-slate-200 pt-3 font-mono text-xs tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Entry</span>
                    <span className="text-[#0F172A] font-medium">{formatPrice(sig.entryPrice, dec)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Stop Loss</span>
                    <span className="text-red-700 font-medium">{formatPrice(sig.stopLoss, dec)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Take Profit</span>
                    <span className="text-emerald-700 font-medium">{formatPrice(sig.takeProfit, dec)}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        <p className="mt-5 text-xs text-slate-500">
          Analytical decision support only. No algorithmic signal guarantees future performance or profit.
        </p>
      </section>

      {/* Mobile App, PWA & Android APK Section */}
      <section id="mobile" className="border-t border-slate-200 bg-white py-20 dark:border-zinc-800 dark:bg-zinc-950">
        <div className="mx-auto grid max-w-7xl items-stretch gap-10 px-6 lg:grid-cols-2">
          <div className="flex flex-col justify-center">
            <p className="text-xs font-semibold text-blue-700">Web · PWA · Android · iOS-ready</p>
            <h2 className="mt-3 font-display text-3xl font-bold text-[#0F172A] font-balance">
              One account across desktop, web app, and mobile.
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-slate-600">
              Install LiveMarketHub directly as a Progressive Web App with offline-ready caching, or compile signed Android APK and Google Play AAB packages from the included Capacitor project sharing the exact same backend and ledger.
            </p>
            <ul className="mt-6 space-y-2.5 text-sm text-slate-700">
              <li className="flex items-center gap-2.5">
                <Check className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>Installable PWA with custom icons and standalone launch</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Check className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>Capacitor Android APK &amp; AAB build configuration included</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Check className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>iOS architecture prepared for Xcode / TestFlight compilation</span>
              </li>
            </ul>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <PWAInstallButton variant="primary" label="Install Web App" />
              <button
                type="button"
                onClick={() => setShowApkGuide(true)}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-[#0F172A] hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Android APK &amp; iOS Setup</span>
              </button>
            </div>
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-[#F5F5F5] shadow-xs">
            <img
              src="/src/assets/images/mobile_fintech_device_1798107656141.jpg"
              alt="Matte black smartphone hardware on dark slate"
              referrerPolicy="no-referrer"
              className="h-full min-h-[280px] w-full object-cover"
            />
          </div>
        </div>
      </section>

      {/* Security & Compliance Section */}
      <section id="security" className="border-t border-slate-200 bg-[#F5F5F5] py-20 dark:border-zinc-800 dark:bg-[#09090b]">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-6 lg:grid-cols-12">
          <div className="lg:col-span-4 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
            <img
              src="/src/assets/images/institutional_vault_texture_1798107656446.jpg"
              alt="Brushed navy anodized metal architectural geometry"
              referrerPolicy="no-referrer"
              className="h-56 w-full object-cover"
            />
          </div>
          <div className="lg:col-span-8 flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
            <div className="max-w-xl">
              <div className="flex items-center gap-2 text-blue-700">
                <ShieldCheck className="w-5 h-5" />
                <span className="text-xs font-semibold">Security &amp; Regulatory Readiness</span>
              </div>
              <h2 className="mt-3 font-display text-3xl font-bold text-[#0F172A] font-balance">
                Zero fabricated balances. Strict server verification.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">
                Customer funds are never credited from client screenshots or unverified transaction hashes. Real-money brokerage and payment settlement remain locked until licensed M-Pesa Daraja, crypto custody, MT5, and Binance credentials are configured and verified.
              </p>
            </div>
            <button
              type="button"
              onClick={isSignedIn ? onEnterApp : onSignIn}
              disabled={!isSignedIn && authBusy}
              className="inline-flex items-center gap-2 self-start rounded-lg bg-blue-600 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-700 transition-colors cursor-pointer disabled:cursor-wait disabled:opacity-70 md:self-center whitespace-nowrap"
            >
              <span>{isSignedIn ? 'Open Terminal' : authBusy ? 'Connecting…' : 'Create account with Google'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white py-10 dark:border-zinc-800 dark:bg-zinc-950">
        <div className="mx-auto max-w-7xl px-6 flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div>
            <Logo />
            <p className="mt-2 max-w-md text-xs leading-relaxed text-slate-500">
              Risk warning: Trading Forex and cryptocurrencies involves high risk and may result in loss of capital. Obtain applicable regulatory authorizations before accepting live customer funds.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs font-medium text-slate-600">
            <a href="#markets" className="hover:text-[#0F172A]">Markets</a>
            <a href="#platform" className="hover:text-[#0F172A]">Platform</a>
            <a href="#signals" className="hover:text-[#0F172A]">Signals</a>
            <a href="#mobile" className="hover:text-[#0F172A]">Mobile App</a>
            <span className="text-slate-400">© {new Date().getFullYear()} LiveMarketHub</span>
          </div>
        </div>
      </footer>

      {/* Android APK / iOS Build Instructions Modal */}
      {showApkGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="font-display text-lg font-semibold text-[#0F172A]">Android APK, AAB &amp; iOS Build</h3>
                <p className="mt-1 text-xs text-slate-500">Package ID: com.livemarkethub.app · Capacitor ready</p>
              </div>
              <button
                type="button"
                onClick={() => setShowApkGuide(false)}
                className="rounded-lg p-1 text-slate-500 hover:text-[#0F172A] cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-xs leading-relaxed text-slate-700">
              <p>The project includes <code className="font-mono text-blue-700">capacitor.config.ts</code> sharing the same React UI and backend APIs. To produce a signed release APK or Play Store AAB:</p>
              <pre className="overflow-x-auto rounded-lg border border-slate-200 bg-[#F5F5F5] p-3 font-mono text-[11px] text-[#0F172A]">{`npm run build
npm install @capacitor/core @capacitor/cli @capacitor/android @capacitor/ios
npx cap add android
npx cap sync android
npx cap open android`}</pre>
              <p className="text-slate-600">
                In Android Studio, use Build &rarr; Generate Signed Bundle / APK to sign your production release. For iOS, run <code className="font-mono text-[#0F172A]">npx cap add ios &amp;&amp; npx cap sync ios</code> on macOS with Xcode.
              </p>
            </div>
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setShowApkGuide(false)}
                className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 cursor-pointer"
              >
                Close Guide
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
