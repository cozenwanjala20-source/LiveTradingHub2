import { useEffect, useState } from 'react';
import {
  Activity,
  ArrowDownToLine,
  ArrowUpFromLine,
  Bell,
  Bot,
  CandlestickChart as CandleIcon,
  Globe,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  Settings,
  ShieldCheck,
  Sun,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { Logo } from './Logo.tsx';
import { CandlestickChart } from './CandlestickChart.tsx';
import { LiveModeModal } from './LiveModeModal.tsx';
import { PWAInstallButton } from './PWAInstallButton.tsx';
import { WalletSection } from './WalletSection.tsx';
import { SignalsBotsSection } from './SignalsBotsSection.tsx';
import { SettingsSupportSection } from './SettingsSupportSection.tsx';
import { AdminPanel } from './AdminPanel.tsx';
import {
  closeDemoPosition,
  markNotificationRead,
  openDemoPosition,
  updateProfileSettings,
} from '../lib/firestoreService.ts';
import type {
  AdminAuditLog,
  Candle,
  DepositRecord,
  LedgerEntry,
  MarketQuote,
  NotificationItem,
  PlatformConfig,
  ProvidersStatus,
  SignalReport,
  SupportTicket,
  TradingBot,
  TradingMode,
  TradingPosition,
  UserProfile,
  WalletAccount,
  WithdrawalRecord,
} from '../types/index.ts';
import {
  PRICE_SCALE,
  QTY_SCALE,
  formatMinorUnits,
  formatPrice,
  formatTimestamp,
  toMinorUnits,
} from '../types/index.ts';

type DashTab =
  | 'overview'
  | 'forex'
  | 'crypto'
  | 'signals'
  | 'bots'
  | 'wallet'
  | 'deposit'
  | 'withdraw'
  | 'transactions'
  | 'settings'
  | 'support'
  | 'admin';

interface DashboardProps {
  user: User;
  profile: UserProfile;
  isAdmin: boolean;
  forex: MarketQuote[];
  crypto: MarketQuote[];
  signals: SignalReport[];
  providers: ProvidersStatus | null;
  realWallets: WalletAccount[];
  demoWallets: WalletAccount[];
  ledger: LedgerEntry[];
  deposits: DepositRecord[];
  withdrawals: WithdrawalRecord[];
  positions: TradingPosition[];
  bots: TradingBot[];
  tickets: SupportTicket[];
  notifications: NotificationItem[];
  platformConfig: PlatformConfig | null;
  adminData: {
    users: UserProfile[];
    deposits: DepositRecord[];
    withdrawals: WithdrawalRecord[];
    positions: TradingPosition[];
    tickets: SupportTicket[];
    logs: AdminAuditLog[];
  } | null;
  onRefresh: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onGoLanding: () => void;
  isDark: boolean;
  onToggleTheme: () => void;
}

export function Dashboard({
  user,
  profile,
  isAdmin,
  forex,
  crypto,
  signals,
  providers,
  realWallets,
  demoWallets,
  ledger,
  deposits,
  withdrawals,
  positions,
  bots,
  tickets,
  notifications,
  platformConfig,
  adminData,
  onRefresh,
  onSignOut,
  onGoLanding,
  isDark,
  onToggleTheme,
}: DashboardProps) {
  const [tab, setTab] = useState<DashTab>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [tradingMode, setTradingMode] = useState<TradingMode>('demo');
  const [showLiveModal, setShowLiveModal] = useState(false);

  const [selectedSymbol, setSelectedSymbol] = useState('BTCUSDT');
  const [chartInterval, setChartInterval] = useState<'15m' | '1h' | '4h' | '1d'>('1h');
  const [candles, setCandles] = useState<Candle[]>([]);
  const [showEMA, setShowEMA] = useState(true);
  const [showBB, setShowBB] = useState(false);
  const [showRSI, setShowRSI] = useState(true);
  const [showMACD, setShowMACD] = useState(false);

  const [orderSide, setOrderSide] = useState<'BUY' | 'SELL'>('BUY');
  const [orderMargin, setOrderMargin] = useState('250');
  const [orderSl, setOrderSl] = useState('');
  const [orderTp, setOrderTp] = useState('');
  const [tradeFeedback, setTradeFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [tradeBusy, setTradeBusy] = useState(false);

  const allQuotes = [...forex, ...crypto];
  const activeQuote = allQuotes.find((q) => q.symbol === selectedSymbol) || crypto[0] || forex[0];
  const activeSignal = signals.find((s) => s.symbol === selectedSymbol);

  useEffect(() => {
    let active = true;
    fetch(`/api/markets/klines?symbol=${encodeURIComponent(selectedSymbol)}&interval=${chartInterval}&limit=80`)
      .then((r) => r.json())
      .then((json: { candles?: Candle[] }) => {
        if (active && Array.isArray(json.candles)) setCandles(json.candles);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [selectedSymbol, chartInterval]);

  const demoUsd = demoWallets.find((w) => w.currency === 'USD');
  const realUsd = realWallets.find((w) => w.currency === 'USD');
  const openPositions = positions.filter((p) => p.status === 'open' && p.mode === tradingMode);
  const totalRealizedPnlMinor = positions
    .filter((p) => p.status === 'closed' && p.mode === tradingMode)
    .reduce((acc, p) => acc + p.realizedPnlMinor, 0);
  const totalDepositsConfirmed = deposits.filter((d) => d.status === 'confirmed' && d.currency === 'USD').reduce((a, b) => a + b.amountMinor, 0);
  const totalWithdrawalsCompleted = withdrawals.filter((w) => w.status === 'completed' && w.currency === 'USD').reduce((a, b) => a + b.amountMinor, 0);
  const unreadCount = notifications.filter((n) => !n.read).length;

  const navItems: Array<{ id: DashTab; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'forex', label: 'Forex', icon: Globe },
    { id: 'crypto', label: 'Crypto', icon: CandleIcon },
    { id: 'signals', label: 'AI Signals', icon: TrendingUp },
    { id: 'bots', label: 'Trading Bots', icon: Bot },
    { id: 'wallet', label: 'Wallet', icon: Wallet },
    { id: 'deposit', label: 'Deposit', icon: ArrowDownToLine },
    { id: 'withdraw', label: 'Withdraw', icon: ArrowUpFromLine },
    { id: 'transactions', label: 'Ledger', icon: History },
    { id: 'settings', label: 'Settings', icon: Settings },
    { id: 'support', label: 'Support', icon: MessageSquare },
    ...(isAdmin ? [{ id: 'admin' as DashTab, label: 'Admin', icon: ShieldCheck }] : []),
  ];

  const switchMarketTab = (next: 'forex' | 'crypto', sym?: string) => {
    setTab(next);
    setSelectedSymbol(sym || (next === 'forex' ? 'EURUSD' : 'BTCUSDT'));
    setTradeFeedback(null);
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeQuote) return;
    setTradeFeedback(null);
    if (platformConfig?.tradingPaused) {
      setTradeFeedback({ type: 'err', text: 'Trading is temporarily paused by platform administration.' });
      return;
    }

    if (tradingMode === 'live') {
      const pre = await fetch('/api/trades/live-preflight', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          market: activeQuote.market,
          symbol: activeQuote.symbol,
          userConfirmedLive: profile.liveModeConfirmed,
        }),
      });
      const json = (await pre.json()) as { allowed?: boolean; error?: string };
      if (!pre.ok || !json.allowed) {
        setTradeFeedback({ type: 'err', text: json.error || 'Live orders are disabled without verified broker API keys.' });
        return;
      }
      return;
    }

    const marginMinor = toMinorUnits(orderMargin, 'USD');
    const availableDemoMinor = demoUsd?.availableMinor ?? 0;
    if (marginMinor < 1000) {
      setTradeFeedback({ type: 'err', text: 'Minimum demo order allocation is $10.00.' });
      return;
    }
    if (marginMinor > availableDemoMinor) {
      setTradeFeedback({ type: 'err', text: 'Insufficient virtual demo USD balance.' });
      return;
    }

    setTradeBusy(true);
    try {
      const entryPriceScaled = Math.round(activeQuote.price * PRICE_SCALE);
      const qtyUnits = (marginMinor / 100) / Math.max(0.0001, activeQuote.price);
      const quantityScaled = Math.max(1, Math.round(qtyUnits * QTY_SCALE));
      const stopLossScaled = orderSl ? Math.round(Number(orderSl) * PRICE_SCALE) : 0;
      const takeProfitScaled = orderTp ? Math.round(Number(orderTp) * PRICE_SCALE) : 0;

      await openDemoPosition({
        uid: user.uid,
        market: activeQuote.market,
        symbol: activeQuote.symbol,
        side: orderSide,
        marginMinor,
        quantityScaled,
        entryPriceScaled,
        stopLossScaled,
        takeProfitScaled,
        availableDemoMinor,
        allocatedDemoMinor: demoUsd?.allocatedMinor ?? 0,
      });
      await onRefresh();
      setTradeFeedback({ type: 'ok', text: `Demo ${orderSide} order opened on ${activeQuote.displaySymbol}.` });
    } catch (err) {
      setTradeFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Unable to open demo order.' });
    } finally {
      setTradeBusy(false);
    }
  };

  const handleClosePosition = async (pos: TradingPosition) => {
    const q = allQuotes.find((x) => x.symbol === pos.symbol);
    const exitPrice = q ? q.price : pos.entryPriceScaled / PRICE_SCALE;
    const entryPrice = pos.entryPriceScaled / PRICE_SCALE;
    const qty = pos.quantityScaled / QTY_SCALE;
    const diff = pos.side === 'BUY' ? exitPrice - entryPrice : entryPrice - exitPrice;
    const realizedPnlMinor = Math.round(diff * qty * 100);
    const marginReleasedMinor = Math.max(100, Math.round(entryPrice * qty * 100));

    await closeDemoPosition({
      uid: user.uid,
      position: pos,
      exitPriceScaled: Math.round(exitPrice * PRICE_SCALE),
      realizedPnlMinor,
      marginReleasedMinor,
      availableDemoMinor: demoUsd?.availableMinor ?? 0,
      allocatedDemoMinor: demoUsd?.allocatedMinor ?? 0,
    });
    await onRefresh();
  };

  const renderTradingTerminal = (market: 'forex' | 'crypto') => {
    const pairs = market === 'forex' ? forex : crypto;
    return (
      <div className="space-y-5">
        <div className="flex gap-2 overflow-x-auto pb-1">
          {pairs.map((q) => {
            const active = q.symbol === selectedSymbol;
            const pos = q.change24hPct >= 0;
            return (
              <button
                key={q.symbol}
                type="button"
                onClick={() => {
                  setSelectedSymbol(q.symbol);
                  setTradeFeedback(null);
                }}
                className={`rounded-lg border px-3.5 py-2 text-left transition-colors shrink-0 cursor-pointer ${
                  active ? 'border-blue-600 bg-blue-50' : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="text-xs font-semibold text-[#0F172A]">{q.displaySymbol}</div>
                <div className="mt-0.5 flex items-center gap-2 font-mono text-[11px] tabular-nums">
                  <span className="text-slate-800">{formatPrice(q.price, q.decimals)}</span>
                  <span className={pos ? 'text-emerald-700 font-medium' : 'text-red-700 font-medium'}>
                    {pos ? '+' : ''}{q.change24hPct.toFixed(2)}%
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        <div className="grid gap-5 xl:grid-cols-12">
          <div className="xl:col-span-8 rounded-xl border border-slate-200 bg-white p-4 space-y-3 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-[#F5F5F5] p-0.5">
                {(['15m', '1h', '4h', '1d'] as const).map((tf) => (
                  <button
                    key={tf}
                    type="button"
                    onClick={() => setChartInterval(tf)}
                    className={`rounded px-2.5 py-1 text-xs font-mono font-medium cursor-pointer ${chartInterval === tf ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-[#0F172A]'}`}
                  >
                    {tf}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                {[
                  { label: 'EMA 9/21', on: showEMA, toggle: () => setShowEMA(!showEMA) },
                  { label: 'BB', on: showBB, toggle: () => setShowBB(!showBB) },
                  { label: 'RSI', on: showRSI, toggle: () => setShowRSI(!showRSI) },
                  { label: 'MACD', on: showMACD, toggle: () => setShowMACD(!showMACD) },
                ].map((ind) => (
                  <button
                    key={ind.label}
                    type="button"
                    onClick={ind.toggle}
                    className={`rounded-md border px-2.5 py-1 font-medium cursor-pointer ${
                      ind.on ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-slate-200 bg-white text-slate-600 hover:text-[#0F172A]'
                    }`}
                  >
                    {ind.label}
                  </button>
                ))}
              </div>
            </div>

            <CandlestickChart
              candles={candles}
              decimals={activeQuote?.decimals ?? 2}
              symbol={activeQuote?.displaySymbol ?? selectedSymbol}
              showEMA={showEMA}
              showBB={showBB}
              showRSI={showRSI}
              showMACD={showMACD}
              support={activeSignal?.indicators.support}
              resistance={activeSignal?.indicators.resistance}
            />

            {activeSignal && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 text-xs">
                <div className="text-slate-700">
                  Rule signal:{' '}
                  <span className={`font-mono font-bold ${activeSignal.action === 'BUY' ? 'text-emerald-700' : activeSignal.action === 'SELL' ? 'text-red-700' : 'text-amber-700'}`}>
                    {activeSignal.action}
                  </span>
                  <span className="text-slate-500"> · {activeSignal.confidence}% aligned · {activeSignal.trend} trend</span>
                </div>
                <span className="text-[11px] text-slate-500">
                  {activeQuote?.source === 'binance_live' ? 'Binance live feed' : 'Spot FX reference'}
                </span>
              </div>
            )}
          </div>

          <div className="xl:col-span-4 rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4 shadow-xs">
            <form onSubmit={handlePlaceOrder} className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-semibold text-[#0F172A]">Order Ticket</h3>
                <span className={`text-xs font-semibold ${tradingMode === 'demo' ? 'text-blue-700' : 'text-amber-700'}`}>
                  {tradingMode === 'demo' ? 'Demo Mode' : 'Live Mode'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-slate-200 bg-[#F5F5F5] p-1">
                <button
                  type="button"
                  onClick={() => setOrderSide('BUY')}
                  className={`rounded-md py-2 text-xs font-semibold cursor-pointer ${orderSide === 'BUY' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-[#0F172A]'}`}
                >
                  BUY
                </button>
                <button
                  type="button"
                  onClick={() => setOrderSide('SELL')}
                  className={`rounded-md py-2 text-xs font-semibold cursor-pointer ${orderSide === 'SELL' ? 'bg-red-600 text-white' : 'text-slate-600 hover:text-[#0F172A]'}`}
                >
                  SELL
                </button>
              </div>

              <div className="rounded-lg border border-slate-200 bg-[#F5F5F5] p-3 text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-600">Market Price</span>
                  <span className="font-mono font-semibold text-[#0F172A] tabular-nums">
                    {activeQuote ? formatPrice(activeQuote.price, activeQuote.decimals) : '—'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Available ({tradingMode === 'demo' ? 'Demo' : 'Real'} USD)</span>
                  <span className="font-mono text-[#0F172A] font-medium tabular-nums">
                    {formatMinorUnits(tradingMode === 'demo' ? demoUsd?.availableMinor ?? 0 : realUsd?.availableMinor ?? 0, 'USD')}
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">Allocation (USD)</label>
                <input
                  type="number"
                  min="10"
                  step="10"
                  value={orderMargin}
                  onChange={(e) => setOrderMargin(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-[#0F172A] focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Stop Loss (opt.)</label>
                  <input
                    type="text"
                    value={orderSl}
                    onChange={(e) => setOrderSl(e.target.value)}
                    placeholder={activeSignal ? formatPrice(activeSignal.stopLoss, activeQuote?.decimals ?? 2) : 'Price'}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono text-[#0F172A] focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Take Profit (opt.)</label>
                  <input
                    type="text"
                    value={orderTp}
                    onChange={(e) => setOrderTp(e.target.value)}
                    placeholder={activeSignal ? formatPrice(activeSignal.takeProfit, activeQuote?.decimals ?? 2) : 'Price'}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono text-[#0F172A] focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              {tradeFeedback && (
                <div className={`rounded-lg border px-3 py-2 text-xs ${tradeFeedback.type === 'ok' ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-red-200 bg-red-50 text-red-900'}`}>
                  {tradeFeedback.text}
                </div>
              )}

              <button
                type="submit"
                disabled={tradeBusy}
                className="w-full rounded-lg bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 transition-colors cursor-pointer disabled:opacity-50"
              >
                {tradingMode === 'live'
                  ? 'Verify Broker & Execute Live'
                  : `Place Demo ${orderSide} Order`}
              </button>
            </form>

            <p className="text-[11px] text-slate-500">
              Demo trades never route to real brokers. Live orders require server-side {market === 'forex' ? 'MT5' : 'Binance'} credentials.
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto shadow-xs">
          <div className="border-b border-slate-200 px-5 py-3.5 text-sm font-semibold text-[#0F172A]">
            Open {tradingMode === 'demo' ? 'Demo' : 'Live'} Positions ({openPositions.length})
          </div>
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-[#FAFAFA] text-slate-600">
                <th className="px-5 py-3">Pair</th>
                <th className="px-5 py-3">Side</th>
                <th className="px-5 py-3 text-right">Entry</th>
                <th className="px-5 py-3 text-right">Current</th>
                <th className="px-5 py-3 text-right">Est. PnL</th>
                <th className="px-5 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {openPositions.map((pos) => {
                const q = allQuotes.find((x) => x.symbol === pos.symbol);
                const entry = pos.entryPriceScaled / PRICE_SCALE;
                const cur = q?.price ?? entry;
                const qty = pos.quantityScaled / QTY_SCALE;
                const estPnlMinor = Math.round((pos.side === 'BUY' ? cur - entry : entry - cur) * qty * 100);
                return (
                  <tr key={pos.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3 font-semibold text-[#0F172A]">{pos.symbol}</td>
                    <td className={`px-5 py-3 font-semibold ${pos.side === 'BUY' ? 'text-emerald-700' : 'text-red-700'}`}>{pos.side}</td>
                    <td className="px-5 py-3 text-right font-mono tabular-nums text-slate-700">{formatPrice(entry, q?.decimals ?? 2)}</td>
                    <td className="px-5 py-3 text-right font-mono tabular-nums text-[#0F172A] font-medium">{formatPrice(cur, q?.decimals ?? 2)}</td>
                    <td className={`px-5 py-3 text-right font-mono font-semibold tabular-nums ${estPnlMinor >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>
                      {formatMinorUnits(estPnlMinor, 'USD')}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleClosePosition(pos)}
                        className="rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-[#0F172A] hover:bg-slate-100 cursor-pointer"
                      >
                        Close
                      </button>
                    </td>
                  </tr>
                );
              })}
              {openPositions.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-slate-500">
                    No open {tradingMode} positions.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#F5F5F5] text-[#0F172A] flex dark:bg-[#09090b] dark:text-zinc-50">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-60 flex-col border-r border-slate-200 bg-white shrink-0 dark:border-zinc-800 dark:bg-zinc-950">
        <div className="flex h-16 items-center px-5 border-b border-slate-200">
          <button type="button" onClick={onGoLanding} className="cursor-pointer">
            <Logo />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                  active ? 'bg-blue-50 text-blue-700 font-semibold' : 'text-slate-700 hover:bg-slate-100 hover:text-[#0F172A]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-4 space-y-3">
          <div className="flex items-center gap-2.5">
            <img
              src="/src/assets/images/analyst_avatar_1798107655381.jpg"
              alt={profile.fullName}
              referrerPolicy="no-referrer"
              className="h-9 w-9 rounded-full object-cover border border-slate-200"
            />
            <div className="min-w-0">
              <div className="truncate text-xs font-semibold text-[#0F172A]">{profile.fullName}</div>
              <div className="truncate text-[11px] text-slate-500">{isAdmin ? 'Administrator' : 'Trader Account'}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white py-2 text-xs font-medium text-[#0F172A] hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/40" onClick={() => setSidebarOpen(false)} />
          <aside className="relative w-64 bg-white border-r border-slate-200 flex flex-col z-10 shadow-xl dark:border-zinc-800 dark:bg-zinc-950">
            <div className="flex h-16 items-center justify-between px-4 border-b border-slate-200">
              <Logo />
              <button type="button" onClick={() => setSidebarOpen(false)} className="p-1 text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setTab(item.id);
                      setSidebarOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ${
                      tab === item.id ? 'bg-blue-50 text-blue-700 font-semibold' : 'text-slate-700'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-200">
              <button type="button" onClick={onSignOut} className="w-full rounded-lg border border-slate-300 py-2 text-xs font-medium text-[#0F172A]">
                Sign Out
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 sm:px-6 backdrop-blur-md dark:border-zinc-800 dark:bg-zinc-950/95">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden rounded-lg p-1.5 text-slate-700 hover:bg-slate-100"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="font-display text-base sm:text-lg font-bold text-[#0F172A] capitalize truncate">
              {tab === 'transactions' ? 'Double-Entry Ledger' : tab === 'signals' ? 'AI Signals' : tab === 'bots' ? 'Trading Bots' : tab}
            </h1>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <PWAInstallButton />

            <button
              type="button"
              onClick={onToggleTheme}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-600 transition-colors hover:bg-slate-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <div className="inline-flex items-center rounded-lg border border-slate-200 bg-[#F5F5F5] p-0.5">
              <button
                type="button"
                onClick={() => setTradingMode('demo')}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                  tradingMode === 'demo' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-[#0F172A]'
                }`}
              >
                DEMO
              </button>
              <button
                type="button"
                onClick={() => {
                  if (profile.liveModeConfirmed) {
                    setTradingMode('live');
                  } else {
                    setShowLiveModal(true);
                  }
                }}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                  tradingMode === 'live' ? 'bg-amber-600 text-white' : 'text-slate-600 hover:text-[#0F172A]'
                }`}
              >
                LIVE
              </button>
            </div>

            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen(!notifOpen)}
                className="relative rounded-lg border border-slate-300 bg-white p-2 text-slate-700 hover:bg-slate-100 cursor-pointer"
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 rounded-full bg-blue-600 px-1.5 text-[10px] font-semibold text-white">
                    {unreadCount}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-xl border border-slate-200 bg-white p-3 z-50 shadow-lg">
                  <div className="flex items-center justify-between px-1 pb-2 text-xs font-semibold text-[#0F172A] border-b border-slate-200">
                    <span>Notifications</span>
                    <button type="button" onClick={() => setNotifOpen(false)} className="text-slate-500 hover:text-[#0F172A] cursor-pointer">
                      Close
                    </button>
                  </div>
                  <div className="mt-2 max-h-64 overflow-y-auto space-y-2">
                    {notifications.length === 0 ? (
                      <p className="py-4 text-center text-xs text-slate-500">No alerts yet.</p>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={async () => {
                            if (!n.read) {
                              await markNotificationRead(n.id);
                              await onRefresh();
                            }
                          }}
                          className={`w-full text-left rounded-lg border p-2.5 text-xs ${n.read ? 'border-slate-200 bg-[#FAFAFA] text-slate-600' : 'border-blue-200 bg-blue-50 text-[#0F172A]'}`}
                        >
                          <div className="font-semibold text-[#0F172A]">{n.title}</div>
                          <div className="mt-0.5 leading-relaxed">{n.message}</div>
                          <div className="mt-1 text-[10px] text-slate-500">{formatTimestamp(n.createdAt)}</div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {platformConfig?.announcement && (
          <div className="border-b border-blue-200 bg-blue-50 px-6 py-2 text-xs font-medium text-blue-900">
            {platformConfig.announcement}
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 pb-20 lg:pb-8 max-w-[1440px] w-full mx-auto">
          {tab === 'overview' && (
            <div className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                  <div className="text-xs font-medium text-slate-600">Real Wallet (USD)</div>
                  <div className="mt-2 font-mono text-2xl font-semibold text-[#0F172A] tabular-nums">
                    {formatMinorUnits(realUsd?.availableMinor ?? 0, 'USD')}
                  </div>
                  <div className="mt-1.5 text-[11px] text-slate-500">
                    Deposits {formatMinorUnits(totalDepositsConfirmed, 'USD')} · Withdrawals {formatMinorUnits(totalWithdrawalsCompleted, 'USD')}
                  </div>
                </div>
                <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-5 shadow-xs">
                  <div className="text-xs font-semibold text-blue-800">Demo Trading Capital</div>
                  <div className="mt-2 font-mono text-2xl font-semibold text-[#0F172A] tabular-nums">
                    {formatMinorUnits(demoUsd?.availableMinor ?? 1000000, 'USD')}
                  </div>
                  <div className="mt-1.5 text-[11px] text-blue-700">
                    Margin allocated: {formatMinorUnits(demoUsd?.allocatedMinor ?? 0, 'USD')}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                  <div className="text-xs font-medium text-slate-600">Realized Trading PnL ({tradingMode})</div>
                  <div className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${totalRealizedPnlMinor >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>
                    {formatMinorUnits(totalRealizedPnlMinor, 'USD')}
                  </div>
                  <div className="mt-1.5 text-[11px] text-slate-500">{openPositions.length} open positions</div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                  <div className="text-xs font-medium text-slate-600">Automation &amp; Security</div>
                  <div className="mt-2 font-mono text-2xl font-semibold text-[#0F172A] tabular-nums">
                    {bots.filter((b) => b.status === 'active').length}/{bots.length} Bots
                  </div>
                  <div className="mt-1.5 text-[11px] text-slate-500">
                    KYC: {profile.kycStatus} · 2FA: {profile.twoFactorEnabled ? 'On' : 'Off'}
                  </div>
                </div>
              </div>

              <div className="grid gap-6 xl:grid-cols-12">
                <div className="xl:col-span-7 rounded-xl border border-slate-200 bg-white shadow-xs">
                  <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
                    <h2 className="font-display text-sm font-semibold text-[#0F172A]">Market Overview</h2>
                    <div className="flex gap-3 text-xs font-semibold">
                      <button type="button" onClick={() => switchMarketTab('crypto')} className="text-blue-600 hover:text-blue-700 cursor-pointer">Crypto</button>
                      <button type="button" onClick={() => switchMarketTab('forex')} className="text-blue-600 hover:text-blue-700 cursor-pointer">Forex</button>
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <tbody className="divide-y divide-slate-200">
                        {[...crypto.slice(0, 4), ...forex.slice(0, 4)].map((q) => {
                          const pos = q.change24hPct >= 0;
                          return (
                            <tr key={q.symbol} className="hover:bg-slate-50">
                              <td className="px-5 py-3">
                                <div className="font-semibold text-[#0F172A]">{q.displaySymbol}</div>
                                <div className="text-[11px] text-slate-500 capitalize">{q.market}</div>
                              </td>
                              <td className="px-5 py-3 text-right font-mono font-medium text-[#0F172A] tabular-nums">
                                {formatPrice(q.price, q.decimals)}
                              </td>
                              <td className={`px-5 py-3 text-right font-mono font-medium tabular-nums ${pos ? 'text-emerald-700' : 'text-red-700'}`}>
                                {pos ? '+' : ''}{q.change24hPct.toFixed(2)}%
                              </td>
                              <td className="px-5 py-3 text-right">
                                <button
                                  type="button"
                                  onClick={() => switchMarketTab(q.market, q.symbol)}
                                  className="text-blue-600 hover:text-blue-700 font-semibold cursor-pointer"
                                >
                                  Chart
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="xl:col-span-5 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="font-display text-sm font-semibold text-[#0F172A]">Recent Ledger Activity</h2>
                    <button type="button" onClick={() => setTab('transactions')} className="text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer">
                      View all
                    </button>
                  </div>
                  <div className="space-y-3">
                    {ledger.slice(0, 6).map((l) => (
                      <div key={l.id} className="flex items-center justify-between gap-3 border-b border-slate-200 pb-2.5 text-xs last:border-0">
                        <div className="min-w-0">
                          <div className="truncate font-semibold text-[#0F172A] capitalize">{l.entryType.replace('_', ' ')}</div>
                          <div className="truncate text-[11px] font-mono text-slate-500">{l.reference} · {l.mode}</div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-mono font-semibold text-[#0F172A] tabular-nums">{formatMinorUnits(l.amountMinor, l.currency)}</div>
                          <div className="text-[10px] text-slate-500">{formatTimestamp(l.createdAt)}</div>
                        </div>
                      </div>
                    ))}
                    {ledger.length === 0 && (
                      <p className="py-8 text-center text-xs text-slate-500">No activity recorded yet.</p>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <button
                  type="button"
                  onClick={() => setTab('deposit')}
                  className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4 hover:border-blue-400 transition-colors cursor-pointer shadow-xs"
                >
                  <div className="text-left">
                    <div className="text-sm font-semibold text-[#0F172A]">Deposit via M-Pesa / Crypto</div>
                    <div className="text-xs text-slate-500 mt-0.5">STK Push &amp; multi-network invoices</div>
                  </div>
                  <ArrowDownToLine className="w-5 h-5 text-blue-600 shrink-0" />
                </button>
                <button
                  type="button"
                  onClick={() => setTab('signals')}
                  className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4 hover:border-blue-400 transition-colors cursor-pointer shadow-xs"
                >
                  <div className="text-left">
                    <div className="text-sm font-semibold text-[#0F172A]">Review AI Technical Signals</div>
                    <div className="text-xs text-slate-500 mt-0.5">EMA, RSI, MACD, Bollinger &amp; Backtest</div>
                  </div>
                  <Activity className="w-5 h-5 text-emerald-700 shrink-0" />
                </button>
                <button
                  type="button"
                  onClick={() => setTab('bots')}
                  className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4 hover:border-blue-400 transition-colors cursor-pointer shadow-xs"
                >
                  <div className="text-left">
                    <div className="text-sm font-semibold text-[#0F172A]">Configure Trading Bots</div>
                    <div className="text-xs text-slate-500 mt-0.5">Risk-bounded rule automation</div>
                  </div>
                  <Bot className="w-5 h-5 text-blue-600 shrink-0" />
                </button>
              </div>
            </div>
          )}

          {tab === 'forex' && renderTradingTerminal('forex')}
          {tab === 'crypto' && renderTradingTerminal('crypto')}

          {(tab === 'signals' || tab === 'bots') && (
            <SignalsBotsSection
              tab={tab}
              uid={user.uid}
              tradingMode={tradingMode}
              signals={signals}
              bots={bots}
              forex={forex}
              crypto={crypto}
              onRefresh={onRefresh}
              onSelectSymbolToTrade={(m, sym) => switchMarketTab(m, sym)}
            />
          )}

          {(tab === 'wallet' || tab === 'deposit' || tab === 'withdraw' || tab === 'transactions') && (
            <WalletSection
              mode={tab}
              uid={user.uid}
              realWallets={realWallets}
              demoWallets={demoWallets}
              ledger={ledger}
              deposits={deposits}
              withdrawals={withdrawals}
              providers={providers}
              platformConfig={platformConfig}
              twoFactorEnabled={profile.twoFactorEnabled}
              defaultPhone={profile.phone || ''}
              onRefresh={onRefresh}
            />
          )}

          {(tab === 'settings' || tab === 'support') && (
            <SettingsSupportSection
              tab={tab}
              profile={profile}
              tickets={tickets}
              providers={providers}
              onRefresh={onRefresh}
            />
          )}

          {tab === 'admin' && isAdmin && adminData && (
            <AdminPanel
              adminUid={user.uid}
              users={adminData.users}
              deposits={adminData.deposits}
              withdrawals={adminData.withdrawals}
              positions={adminData.positions}
              tickets={adminData.tickets}
              logs={adminData.logs}
              platformConfig={platformConfig}
              onRefresh={onRefresh}
            />
          )}
        </main>

        <nav className="fixed bottom-0 inset-x-0 z-30 flex lg:hidden h-14 border-t border-slate-200 bg-white/95 backdrop-blur-md">
          {[
            { id: 'overview' as DashTab, label: 'Home', icon: LayoutDashboard },
            { id: 'crypto' as DashTab, label: 'Trade', icon: CandleIcon },
            { id: 'signals' as DashTab, label: 'Signals', icon: TrendingUp },
            { id: 'wallet' as DashTab, label: 'Wallet', icon: Wallet },
            { id: 'settings' as DashTab, label: 'More', icon: Settings },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex-1 flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
                  tab === item.id ? 'text-blue-700 font-semibold' : 'text-slate-500'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <LiveModeModal
        open={showLiveModal}
        providers={providers}
        onCancel={() => setShowLiveModal(false)}
        onConfirm={async () => {
          await updateProfileSettings(user.uid, { liveModeConfirmed: true });
          await onRefresh();
          setTradingMode('live');
          setShowLiveModal(false);
        }}
      />
    </div>
  );
}
