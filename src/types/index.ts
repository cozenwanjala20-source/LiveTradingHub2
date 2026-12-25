export type Currency = 'KES' | 'USD' | 'USDT' | 'BTC' | 'ETH';
export type TradingMode = 'demo' | 'live';
export type MarketType = 'forex' | 'crypto';

export interface Candle {
  time: number; // unix ms
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface MarketQuote {
  symbol: string;
  displaySymbol: string;
  market: MarketType;
  base: string;
  quote: string;
  price: number;
  change24hPct: number;
  high24h: number;
  low24h: number;
  volume24h: number;
  decimals: number;
  spreadBps: number;
  source: 'binance_live' | 'frankfurter_fx' | 'spot_reference';
  updatedAt: number;
}

export interface SignalReport {
  symbol: string;
  displaySymbol: string;
  market: MarketType;
  action: 'BUY' | 'SELL' | 'HOLD';
  entryPrice: number;
  stopLoss: number;
  takeProfit: number;
  riskRewardRatio: number;
  confidence: number; // 0-100 rule alignment score
  trend: 'bullish' | 'bearish' | 'ranging';
  volatilityPct: number;
  indicators: {
    ema9: number;
    ema21: number;
    rsi14: number;
    macd: number;
    macdSignal: number;
    macdHistogram: number;
    bbUpper: number;
    bbMiddle: number;
    bbLower: number;
    support: number;
    resistance: number;
    atr14: number;
  };
  explanation: string;
  rulesTriggered: string[];
  generatedAt: number;
  source: string;
}

export interface BacktestResult {
  symbol: string;
  totalCandles: number;
  totalTrades: number;
  wins: number;
  losses: number;
  winRatePct: number;
  profitFactor: number;
  maxDrawdownPct: number;
  netReturnPct: number;
  equityCurve: Array<{ time: number; equity: number }>;
  trades: Array<{
    time: number;
    side: 'BUY' | 'SELL';
    entry: number;
    exit: number;
    returnPct: number;
  }>;
}

export interface UserProfile {
  uid: string;
  email: string;
  fullName: string;
  phone?: string;
  countryCode?: string;
  kycStatus: 'unverified' | 'pending' | 'verified' | 'rejected';
  twoFactorEnabled: boolean;
  emailVerified?: boolean;
  phoneVerified?: boolean;
  liveModeConfirmed: boolean;
  accountStatus: 'active' | 'suspended';
  demoCapitalMinor: number;
  role: 'user' | 'admin';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WalletAccount {
  userId: string;
  currency: Currency;
  availableMinor: number;
  pendingDepositMinor: number;
  pendingWithdrawalMinor: number;
  allocatedMinor: number;
  isDemo: boolean;
  updatedAt?: unknown;
}

export interface LedgerEntry {
  id: string;
  userId: string;
  reference: string;
  debitAccount: string;
  creditAccount: string;
  currency: Currency;
  amountMinor: number;
  entryType:
    | 'deposit'
    | 'withdrawal'
    | 'trade_allocation'
    | 'trade_profit'
    | 'trade_loss'
    | 'fee'
    | 'refund'
    | 'demo_reset';
  mode: TradingMode;
  description: string;
  createdAt?: { seconds: number } | unknown;
}

export interface DepositRecord {
  id: string;
  userId: string;
  method: 'mpesa' | 'crypto';
  currency: Currency;
  network: string;
  amountMinor: number;
  phoneNumber?: string;
  depositAddress?: string;
  txHash?: string;
  providerRef: string;
  status: 'pending' | 'awaiting_provider' | 'confirmed' | 'failed' | 'cancelled';
  sandboxMode: boolean;
  createdAt?: { seconds: number } | unknown;
  updatedAt?: { seconds: number } | unknown;
}

export interface WithdrawalRecord {
  id: string;
  userId: string;
  method: 'mpesa' | 'crypto';
  currency: Currency;
  network: string;
  amountMinor: number;
  feeMinor: number;
  destination: string;
  providerRef: string;
  twoFactorConfirmed: boolean;
  status: 'pending_review' | 'processing' | 'completed' | 'failed' | 'rejected';
  sandboxMode: boolean;
  createdAt?: { seconds: number } | unknown;
  updatedAt?: { seconds: number } | unknown;
}

export interface TradingPosition {
  id: string;
  userId: string;
  mode: TradingMode;
  market: MarketType;
  symbol: string;
  side: 'BUY' | 'SELL';
  quantityScaled: number; // 1e4 units for clarity (e.g. 10000 = 1.0000 lot/coin)
  entryPriceScaled: number; // 1e5 for forex, 1e2 for crypto
  stopLossScaled: number;
  takeProfitScaled: number;
  exitPriceScaled?: number;
  realizedPnlMinor: number; // USD cents
  status: 'open' | 'closed';
  createdAt?: { seconds: number } | unknown;
  updatedAt?: { seconds: number } | unknown;
}

export interface TradingBot {
  id: string;
  userId: string;
  name: string;
  market: MarketType;
  symbol: string;
  mode: TradingMode;
  strategy: 'ema_rsi_crossover' | 'macd_momentum' | 'bollinger_reversion';
  maxAllocationMinor: number;
  riskPerTradeBps: number;
  stopLossBps: number;
  takeProfitBps: number;
  status: 'active' | 'paused';
  totalTrades: number;
  realizedPnlMinor: number;
  createdAt?: { seconds: number } | unknown;
  updatedAt?: { seconds: number } | unknown;
}

export interface SupportTicket {
  id: string;
  userId: string;
  subject: string;
  category: 'trading' | 'payment' | 'account' | 'technical';
  referenceId?: string;
  message: string;
  status: 'open' | 'in_progress' | 'resolved' | 'closed';
  adminReply: string;
  createdAt?: { seconds: number } | unknown;
  updatedAt?: { seconds: number } | unknown;
}

export interface NotificationItem {
  id: string;
  userId: string;
  title: string;
  message: string;
  category: 'deposit' | 'withdrawal' | 'trade' | 'security' | 'system';
  read: boolean;
  createdAt?: { seconds: number } | unknown;
}

export interface PlatformConfig {
  tradingPaused: boolean;
  mpesaMinDepositKesMinor: number;
  mpesaMaxWithdrawalKesMinor: number;
  mpesaWithdrawalFeeBps: number;
  cryptoWithdrawalFeeUsdMinor: number;
  maxLeverage: number;
  announcement: string;
  updatedAt?: unknown;
}

export interface AdminAuditLog {
  id: string;
  adminUid: string;
  action: string;
  targetType: string;
  targetId: string;
  details: string;
  createdAt?: { seconds: number } | unknown;
}

export interface ProvidersStatus {
  mpesa: { configured: boolean; environment: string; label: string };
  cryptoGateway: { configured: boolean; provider: string };
  mt5Forex: { configured: boolean };
  binanceCrypto: { configured: boolean; environment: string };
  webPush: { configured: boolean };
  liveTradingAllowed: boolean;
}

// Strict integer minor-unit definitions (zero float arithmetic in ledger!)
export const CURRENCY_DECIMALS: Record<Currency, number> = {
  KES: 2,
  USD: 2,
  USDT: 6,
  BTC: 8,
  ETH: 6,
};

export const PRICE_SCALE = 100000; // 1e5 exact integer scale for all stored prices
export const QTY_SCALE = 10000; // 1e4 exact integer scale for position quantities

export function toMinorUnits(amountStr: string, currency: Currency): number {
  const decimals = CURRENCY_DECIMALS[currency];
  const cleaned = amountStr.replace(/[^0-9.]/g, '');
  if (!cleaned) return 0;
  const parts = cleaned.split('.');
  const whole = parts[0] || '0';
  const frac = (parts[1] || '').padEnd(decimals, '0').slice(0, decimals);
  const bi = BigInt(whole) * BigInt(10 ** decimals) + BigInt(frac || '0');
  const maxSafe = BigInt(Number.MAX_SAFE_INTEGER);
  return Number(bi > maxSafe ? maxSafe : bi);
}

export function formatMinorUnits(minor: number, currency: Currency, showSymbol = true): string {
  const decimals = CURRENCY_DECIMALS[currency];
  const factor = BigInt(10 ** decimals);
  const sign = minor < 0 ? '−' : '';
  const abs = BigInt(Math.round(Math.abs(minor)));
  const whole = abs / factor;
  const frac = (abs % factor).toString().padStart(decimals, '0');
  const displayFrac = currency === 'KES' || currency === 'USD' ? frac : frac.replace(/0+$/, '').padEnd(2, '0');
  const formattedWhole = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const prefix = showSymbol
    ? currency === 'USD'
      ? '$'
      : currency === 'KES'
        ? 'KSh '
        : ''
    : '';
  const suffix = showSymbol && currency !== 'USD' && currency !== 'KES' ? ` ${currency}` : '';
  return `${sign}${prefix}${formattedWhole}.${displayFrac}${suffix}`;
}

export function formatTimestamp(ts: unknown): string {
  if (!ts) return '—';
  let date: Date | null = null;
  if (typeof ts === 'object' && ts !== null && 'seconds' in ts && typeof (ts as { seconds: number }).seconds === 'number') {
    date = new Date((ts as { seconds: number }).seconds * 1000);
  } else if (typeof ts === 'number') {
    date = new Date(ts);
  } else if (typeof ts === 'string') {
    date = new Date(ts);
  }
  if (!date || Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-GB', {
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatPrice(price: number, decimals = 2): string {
  if (!Number.isFinite(price)) return '—';
  return price.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function generateReference(prefix = 'LMH'): string {
  const rnd = Math.random().toString(36).slice(2, 8).toUpperCase();
  const ts = Date.now().toString(36).toUpperCase().slice(-5);
  return `${prefix}-${ts}-${rnd}`;
}
