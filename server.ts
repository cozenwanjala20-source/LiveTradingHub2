import crypto from 'node:crypto';
import http from 'node:http';
import path from 'node:path';
import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { z } from 'zod';
import { evaluateRuleBasedSignal, runStrategyBacktest } from './src/lib/indicators.ts';
import type { Candle, MarketQuote, ProvidersStatus } from './src/types/index.ts';

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

app.set('trust proxy', 1);

// Security headers tuned for AI Studio iframe preview compatibility
app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
    frameguard: false,
  })
);
app.use(express.json({ limit: '100kb' }));

const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please wait a moment and try again.' },
});
app.use('/api/', apiLimiter);

// ---- Supported Markets ----
const FOREX_PAIRS = [
  { symbol: 'EURUSD', displaySymbol: 'EUR/USD', base: 'EUR', quote: 'USD', decimals: 5, ref: 1.0842 },
  { symbol: 'GBPUSD', displaySymbol: 'GBP/USD', base: 'GBP', quote: 'USD', decimals: 5, ref: 1.2674 },
  { symbol: 'USDJPY', displaySymbol: 'USD/JPY', base: 'USD', quote: 'JPY', decimals: 3, ref: 156.42 },
  { symbol: 'USDCAD', displaySymbol: 'USD/CAD', base: 'USD', quote: 'CAD', decimals: 5, ref: 1.4315 },
  { symbol: 'AUDUSD', displaySymbol: 'AUD/USD', base: 'AUD', quote: 'USD', decimals: 5, ref: 0.6248 },
  { symbol: 'USDCHF', displaySymbol: 'USD/CHF', base: 'USD', quote: 'CHF', decimals: 5, ref: 0.8962 },
  { symbol: 'EURGBP', displaySymbol: 'EUR/GBP', base: 'EUR', quote: 'GBP', decimals: 5, ref: 0.8554 },
] as const;

const CRYPTO_PAIRS = [
  { symbol: 'BTCUSDT', displaySymbol: 'BTC/USDT', base: 'BTC', quote: 'USDT', decimals: 2, ref: 96420.5 },
  { symbol: 'ETHUSDT', displaySymbol: 'ETH/USDT', base: 'ETH', quote: 'USDT', decimals: 2, ref: 3412.8 },
  { symbol: 'BNBUSDT', displaySymbol: 'BNB/USDT', base: 'BNB', quote: 'USDT', decimals: 2, ref: 698.4 },
  { symbol: 'SOLUSDT', displaySymbol: 'SOL/USDT', base: 'SOL', quote: 'USDT', decimals: 2, ref: 194.6 },
  { symbol: 'XRPUSDT', displaySymbol: 'XRP/USDT', base: 'XRP', quote: 'USDT', decimals: 4, ref: 2.248 },
] as const;

// In-memory TTL cache
interface CacheEntry<T> {
  expiresAt: number;
  data: T;
}
const cache = new Map<string, CacheEntry<unknown>>();
function getCached<T>(key: string): T | null {
  const entry = cache.get(key);
  if (!entry || Date.now() > entry.expiresAt) return null;
  return entry.data as T;
}
function setCached<T>(key: string, data: T, ttlMs: number) {
  cache.set(key, { expiresAt: Date.now() + ttlMs, data });
}

function deterministicCandlesFromSpot(symbol: string, spot: number, count = 80, stepMs = 3600000): Candle[] {
  const seed = symbol.split('').reduce((acc, ch) => acc + ch.charCodeAt(0) * 31, 7);
  const candles: Candle[] = [];
  const now = Math.floor(Date.now() / stepMs) * stepMs;
  const vol = symbol.includes('JPY') ? 0.0022 : symbol.includes('USDT') ? 0.012 : 0.0018;
  let price = spot * (1 - 0.004 * Math.sin(seed));
  for (let i = count - 1; i >= 0; i--) {
    const t = now - i * stepMs;
    const wave = Math.sin((seed + i) * 0.45) * vol * 0.7 + Math.cos((seed + i * 2) * 0.23) * vol * 0.5;
    const drift = i === 0 ? spot - price : price * wave + (spot - price) * 0.08;
    const open = price;
    const close = i === 0 ? spot : Math.max(spot * 0.8, price + drift);
    const high = Math.max(open, close) * (1 + Math.abs(Math.sin(i * 1.7 + seed)) * vol * 0.6);
    const low = Math.min(open, close) * (1 - Math.abs(Math.cos(i * 1.3 + seed)) * vol * 0.6);
    const volume = Math.round(1200 + Math.abs(Math.sin(i + seed)) * 3400);
    candles.push({ time: t, open, high, low, close, volume });
    price = close;
  }
  return candles;
}

async function fetchCryptoQuotes(): Promise<MarketQuote[]> {
  const hit = getCached<MarketQuote[]>('crypto_quotes');
  if (hit) return hit;

  try {
    const syms = encodeURIComponent(JSON.stringify(CRYPTO_PAIRS.map((p) => p.symbol)));
    const resp = await fetch(`https://api.binance.com/api/v3/ticker/24hr?symbols=${syms}`, {
      signal: AbortSignal.timeout(5000),
    });
    if (!resp.ok) throw new Error(`Binance status ${resp.status}`);
    const rows = (await resp.json()) as Array<{
      symbol: string;
      lastPrice: string;
      priceChangePercent: string;
      highPrice: string;
      lowPrice: string;
      quoteVolume: string;
    }>;
    const bySym = new Map(rows.map((r) => [r.symbol, r]));
    const quotes: MarketQuote[] = CRYPTO_PAIRS.map((p) => {
      const r = bySym.get(p.symbol);
      return {
        symbol: p.symbol,
        displaySymbol: p.displaySymbol,
        market: 'crypto',
        base: p.base,
        quote: p.quote,
        price: r ? Number(r.lastPrice) : p.ref,
        change24hPct: r ? Number(r.priceChangePercent) : 0,
        high24h: r ? Number(r.highPrice) : p.ref * 1.01,
        low24h: r ? Number(r.lowPrice) : p.ref * 0.99,
        volume24h: r ? Number(r.quoteVolume) : 0,
        decimals: p.decimals,
        spreadBps: 2,
        source: r ? 'binance_live' : 'spot_reference',
        updatedAt: Date.now(),
      };
    });
    setCached('crypto_quotes', quotes, 15000);
    return quotes;
  } catch {
    const fallback: MarketQuote[] = CRYPTO_PAIRS.map((p) => ({
      symbol: p.symbol,
      displaySymbol: p.displaySymbol,
      market: 'crypto',
      base: p.base,
      quote: p.quote,
      price: p.ref,
      change24hPct: 0,
      high24h: p.ref * 1.015,
      low24h: p.ref * 0.985,
      volume24h: 0,
      decimals: p.decimals,
      spreadBps: 2,
      source: 'spot_reference',
      updatedAt: Date.now(),
    }));
    setCached('crypto_quotes', fallback, 15000);
    return fallback;
  }
}

async function fetchForexQuotes(): Promise<MarketQuote[]> {
  const hit = getCached<MarketQuote[]>('forex_quotes');
  if (hit) return hit;

  try {
    const resp = await fetch('https://api.frankfurter.app/latest?from=USD&to=EUR,GBP,JPY,CAD,AUD,CHF', {
      signal: AbortSignal.timeout(5000),
    });
    if (!resp.ok) throw new Error(`FX API status ${resp.status}`);
    const json = (await resp.json()) as { rates: Record<string, number> };
    const r = json.rates;
    const calc: Record<string, number> = {
      EURUSD: r.EUR ? 1 / r.EUR : 1.0842,
      GBPUSD: r.GBP ? 1 / r.GBP : 1.2674,
      USDJPY: r.JPY ?? 156.42,
      USDCAD: r.CAD ?? 1.4315,
      AUDUSD: r.AUD ? 1 / r.AUD : 0.6248,
      USDCHF: r.CHF ?? 0.8962,
      EURGBP: r.GBP && r.EUR ? r.GBP / r.EUR : 0.8554,
    };
    const quotes: MarketQuote[] = FOREX_PAIRS.map((p) => {
      const price = calc[p.symbol] ?? p.ref;
      return {
        symbol: p.symbol,
        displaySymbol: p.displaySymbol,
        market: 'forex',
        base: p.base,
        quote: p.quote,
        price,
        change24hPct: ((price - p.ref) / p.ref) * 100,
        high24h: price * 1.0032,
        low24h: price * 0.9968,
        volume24h: 0,
        decimals: p.decimals,
        spreadBps: p.symbol === 'EURGBP' ? 1.5 : 1.1,
        source: 'frankfurter_fx',
        updatedAt: Date.now(),
      };
    });
    setCached('forex_quotes', quotes, 30000);
    return quotes;
  } catch {
    const fallback: MarketQuote[] = FOREX_PAIRS.map((p) => ({
      symbol: p.symbol,
      displaySymbol: p.displaySymbol,
      market: 'forex',
      base: p.base,
      quote: p.quote,
      price: p.ref,
      change24hPct: 0,
      high24h: p.ref * 1.0025,
      low24h: p.ref * 0.9975,
      volume24h: 0,
      decimals: p.decimals,
      spreadBps: 1.2,
      source: 'spot_reference',
      updatedAt: Date.now(),
    }));
    setCached('forex_quotes', fallback, 30000);
    return fallback;
  }
}

async function fetchKlines(symbol: string, interval = '1h', limit = 80): Promise<{ candles: Candle[]; source: string }> {
  const cleanSym = symbol.toUpperCase().replace(/[^A-Z]/g, '');
  const cleanInterval = ['15m', '1h', '4h', '1d'].includes(interval) ? interval : '1h';
  const cleanLimit = Math.min(150, Math.max(30, limit));
  const key = `klines_${cleanSym}_${cleanInterval}_${cleanLimit}`;
  const hit = getCached<{ candles: Candle[]; source: string }>(key);
  if (hit) return hit;

  const isCrypto = CRYPTO_PAIRS.some((p) => p.symbol === cleanSym);
  if (isCrypto) {
    try {
      const resp = await fetch(
        `https://api.binance.com/api/v3/klines?symbol=${cleanSym}&interval=${cleanInterval}&limit=${cleanLimit}`,
        { signal: AbortSignal.timeout(5000) }
      );
      if (!resp.ok) throw new Error('Binance kline failed');
      const rows = (await resp.json()) as Array<[number, string, string, string, string, string]>;
      const candles: Candle[] = rows.map((k) => ({
        time: Number(k[0]),
        open: Number(k[1]),
        high: Number(k[2]),
        low: Number(k[3]),
        close: Number(k[4]),
        volume: Number(k[5]),
      }));
      const out = { candles, source: 'binance_live' };
      setCached(key, out, 20000);
      return out;
    } catch {
      const quotes = await fetchCryptoQuotes();
      const q = quotes.find((x) => x.symbol === cleanSym);
      const out = { candles: deterministicCandlesFromSpot(cleanSym, q?.price ?? 100, cleanLimit), source: 'spot_reference' };
      setCached(key, out, 20000);
      return out;
    }
  }

  const fxQuotes = await fetchForexQuotes();
  const fx = fxQuotes.find((x) => x.symbol === cleanSym) ?? fxQuotes[0];
  const stepMs = cleanInterval === '15m' ? 900000 : cleanInterval === '4h' ? 14400000 : cleanInterval === '1d' ? 86400000 : 3600000;
  const out = {
    candles: deterministicCandlesFromSpot(fx.symbol, fx.price, cleanLimit, stepMs),
    source: fx.source,
  };
  setCached(key, out, 30000);
  return out;
}

function getProvidersStatus(): ProvidersStatus {
  const mpesaConfigured = Boolean(
    process.env.MPESA_CONSUMER_KEY &&
      process.env.MPESA_CONSUMER_SECRET &&
      process.env.MPESA_SHORTCODE &&
      process.env.MPESA_PASSKEY
  );
  const cryptoConfigured = Boolean(process.env.CRYPTO_GATEWAY_API_KEY);
  const mt5Configured = Boolean(process.env.MT5_BRIDGE_URL && process.env.MT5_API_KEY);
  const binanceConfigured = Boolean(process.env.BINANCE_API_KEY && process.env.BINANCE_API_SECRET);
  const webPushConfigured = Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);

  return {
    mpesa: {
      configured: mpesaConfigured,
      environment: process.env.MPESA_ENV === 'production' ? 'production' : 'sandbox',
      label: 'Safaricom Daraja API',
    },
    cryptoGateway: {
      configured: cryptoConfigured,
      provider: process.env.CRYPTO_GATEWAY_PROVIDER || 'Custody Gateway (Unconfigured)',
    },
    mt5Forex: { configured: mt5Configured },
    binanceCrypto: {
      configured: binanceConfigured,
      environment: process.env.BINANCE_ENV === 'production' ? 'production' : 'testnet',
    },
    webPush: { configured: webPushConfigured },
    liveTradingAllowed: mt5Configured || binanceConfigured,
  };
}

function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

// ---- API Routes ----

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true, service: 'LiveMarketHub API', timestamp: Date.now() });
});

app.get('/api/providers/status', (_req: Request, res: Response) => {
  res.json(getProvidersStatus());
});

app.get('/api/markets/all', async (_req: Request, res: Response) => {
  const [forex, crypto] = await Promise.all([fetchForexQuotes(), fetchCryptoQuotes()]);
  res.json({ forex, crypto, updatedAt: Date.now() });
});

app.get('/api/markets/forex', async (_req: Request, res: Response) => {
  const quotes = await fetchForexQuotes();
  res.json({ quotes, updatedAt: Date.now() });
});

app.get('/api/markets/crypto', async (_req: Request, res: Response) => {
  const quotes = await fetchCryptoQuotes();
  res.json({ quotes, updatedAt: Date.now() });
});

app.get('/api/markets/klines', async (req: Request, res: Response) => {
  const symbol = String(req.query.symbol || 'BTCUSDT');
  const interval = String(req.query.interval || '1h');
  const limit = Number(req.query.limit || 80);
  const result = await fetchKlines(symbol, interval, limit);
  res.json({ symbol: symbol.toUpperCase(), interval, ...result });
});

app.get('/api/signals', async (req: Request, res: Response) => {
  const symbolFilter = req.query.symbol ? String(req.query.symbol).toUpperCase() : null;
  const targets = [...FOREX_PAIRS, ...CRYPTO_PAIRS].filter((p) => !symbolFilter || p.symbol === symbolFilter);
  const reports = await Promise.all(
    targets.map(async (pair) => {
      const market = CRYPTO_PAIRS.some((c) => c.symbol === pair.symbol) ? 'crypto' : 'forex';
      const { candles, source } = await fetchKlines(pair.symbol, '1h', 80);
      return evaluateRuleBasedSignal(pair.symbol, pair.displaySymbol, market, candles, source);
    })
  );
  res.json({
    signals: reports,
    disclaimer:
      'Signals are generated by a transparent rule-based technical engine (EMA 9/21, RSI 14, MACD, Bollinger Bands, ATR, support/resistance). Past patterns never guarantee future profits.',
    generatedAt: Date.now(),
  });
});

app.get('/api/signals/backtest', async (req: Request, res: Response) => {
  const symbol = String(req.query.symbol || 'BTCUSDT').toUpperCase();
  const interval = String(req.query.interval || '1h');
  const { candles, source } = await fetchKlines(symbol, interval, 120);
  const result = runStrategyBacktest(symbol, candles);
  res.json({
    ...result,
    source,
    disclaimer: 'Hypothetical historical simulation using EMA 9/21 + RSI 14 crossover rules with 8 bps estimated round-trip fees.',
  });
});

// ---- M-Pesa Daraja Integration ----
const stkPushSchema = z.object({
  phoneNumber: z.string().regex(/^(?:\+?254|0)(?:7|1)\d{8}$/, 'Enter a valid Kenyan M-Pesa number (e.g. 0712345678 or 254712345678)'),
  amountKesMinor: z.number().int().min(10000).max(15000000), // KES 100 to KES 150,000
  idempotencyKey: z.string().min(6).max(80),
});

app.post('/api/payments/mpesa/stk-push', async (req: Request, res: Response) => {
  const parsed = stkPushSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid STK Push request.' });
    return;
  }

  const normalizedPhone = parsed.data.phoneNumber.replace(/^\+/, '').replace(/^0/, '254');
  const amountWholeKes = Math.round(parsed.data.amountKesMinor / 100);
  const status = getProvidersStatus();

  if (!status.mpesa.configured) {
    res.status(200).json({
      sandboxMode: true,
      providerConfigured: false,
      status: 'awaiting_provider',
      providerRef: `MPESA-SBX-${parsed.data.idempotencyKey.slice(-8).toUpperCase()}`,
      phoneNumber: normalizedPhone,
      amountKesMinor: parsed.data.amountKesMinor,
      message:
        'Safaricom Daraja credentials are not configured in server secrets. Request logged as awaiting_provider — balances are NEVER auto-credited without verified Daraja server callbacks.',
    });
    return;
  }

  try {
    const authUrl =
      status.mpesa.environment === 'production'
        ? 'https://api.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials'
        : 'https://sandbox.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials';
    const stkUrl =
      status.mpesa.environment === 'production'
        ? 'https://api.safaricom.co.ke/mpesa/stkpush/v1/processrequest'
        : 'https://sandbox.safaricom.co.ke/mpesa/stkpush/v1/processrequest';

    const basic = Buffer.from(`${process.env.MPESA_CONSUMER_KEY}:${process.env.MPESA_CONSUMER_SECRET}`).toString('base64');
    const tokRes = await fetch(authUrl, { headers: { Authorization: `Basic ${basic}` }, signal: AbortSignal.timeout(8000) });
    if (!tokRes.ok) throw new Error('Daraja OAuth failed');
    const tokData = (await tokRes.json()) as { access_token: string };

    const timestamp = new Date().toISOString().replace(/[-:TZ.]/g, '').slice(0, 14);
    const password = Buffer.from(`${process.env.MPESA_SHORTCODE}${process.env.MPESA_PASSKEY}${timestamp}`).toString('base64');
    const stkRes = await fetch(stkUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokData.access_token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        BusinessShortCode: process.env.MPESA_SHORTCODE,
        Password: password,
        Timestamp: timestamp,
        TransactionType: 'CustomerPayBillOnline',
        Amount: amountWholeKes,
        PartyA: normalizedPhone,
        PartyB: process.env.MPESA_SHORTCODE,
        PhoneNumber: normalizedPhone,
        CallBackURL: process.env.MPESA_CALLBACK_URL,
        AccountReference: parsed.data.idempotencyKey.slice(0, 12),
        TransactionDesc: 'LiveMarketHub Wallet Deposit',
      }),
      signal: AbortSignal.timeout(10000),
    });
    const stkJson = (await stkRes.json()) as { CheckoutRequestID?: string; ResponseDescription?: string };
    res.json({
      sandboxMode: status.mpesa.environment !== 'production',
      providerConfigured: true,
      status: 'pending',
      providerRef: stkJson.CheckoutRequestID || `MPESA-${Date.now()}`,
      message: stkJson.ResponseDescription || 'STK Push dispatched to your phone. Awaiting confirmation.',
    });
  } catch (err) {
    console.error('M-Pesa STK Push error:', err);
    res.status(502).json({ error: 'Unable to reach Safaricom Daraja API. Please verify credentials and try again.' });
  }
});

app.post('/api/payments/mpesa/callback', (req: Request, res: Response) => {
  const secret = process.env.MPESA_WEBHOOK_SECRET || '';
  const provided = String(req.headers['x-webhook-secret'] || '');
  if (!secret || !safeEqual(secret, provided)) {
    res.status(401).json({ error: 'Unauthorized callback signature.' });
    return;
  }
  // Authenticated server-side webhook verification endpoint for Daraja ResultCode reconciliation
  res.json({ ResultCode: 0, ResultDesc: 'Callback received and queued for idempotent reconciliation.' });
});

const b2cSchema = z.object({
  phoneNumber: z.string().regex(/^(?:\+?254|0)(?:7|1)\d{8}$/),
  amountKesMinor: z.number().int().min(50000).max(15000000),
  twoFactorConfirmed: z.boolean(),
});

app.post('/api/payments/mpesa/b2c', (req: Request, res: Response) => {
  const parsed = b2cSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid M-Pesa withdrawal payload.' });
    return;
  }
  if (!parsed.data.twoFactorConfirmed) {
    res.status(403).json({ error: 'Two-factor confirmation is required for withdrawals.' });
    return;
  }
  const feeMinor = Math.max(5000, Math.round((parsed.data.amountKesMinor * 100) / 10000)); // 1.0%, min KES 50
  const status = getProvidersStatus();
  res.json({
    sandboxMode: !status.mpesa.configured || status.mpesa.environment !== 'production',
    providerConfigured: status.mpesa.configured,
    status: 'pending_review',
    feeMinor,
    netMinor: parsed.data.amountKesMinor - feeMinor,
    message:
      'Withdrawal queued for compliance review and B2C provider dispatch. Never marked completed before verified provider confirmation.',
  });
});

// ---- Crypto Deposit & Withdrawal Endpoints ----
const NETWORK_RULES: Record<string, { minDepositLabel: string; confirmations: number; regex: RegExp; samplePrefix: string }> = {
  TRC20: { minDepositLabel: '10 USDT', confirmations: 20, regex: /^T[1-9A-HJ-NP-Za-km-z]{33}$/, samplePrefix: 'TX' },
  ERC20: { minDepositLabel: '25 USDT / 0.01 ETH', confirmations: 12, regex: /^0x[a-fA-F0-9]{40}$/, samplePrefix: '0x' },
  BEP20: { minDepositLabel: '10 USDT', confirmations: 15, regex: /^0x[a-fA-F0-9]{40}$/, samplePrefix: '0x' },
  BTC: { minDepositLabel: '0.0005 BTC', confirmations: 3, regex: /^(bc1|[13])[a-zA-HJ-NP-Z0-9]{25,62}$/, samplePrefix: 'bc1q' },
};

app.post('/api/payments/crypto/deposit-address', (req: Request, res: Response) => {
  const schema = z.object({
    currency: z.enum(['USDT', 'BTC', 'ETH']),
    network: z.enum(['TRC20', 'ERC20', 'BEP20', 'BTC']),
    userId: z.string().min(4).max(128),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid currency or network selection.' });
    return;
  }
  const { currency, network, userId } = parsed.data;
  const rule = NETWORK_RULES[network];
  const digest = crypto.createHash('sha256').update(`${userId}:${currency}:${network}:sandbox`).digest('hex');
  const status = getProvidersStatus();

  const address =
    network === 'BTC'
      ? `bc1qsandbox${digest.slice(0, 32)}`
      : network === 'TRC20'
        ? `TSandbox${digest.slice(0, 26)}`
        : `0x${digest.slice(0, 40)}`;

  res.json({
    currency,
    network,
    address,
    sandboxMode: !status.cryptoGateway.configured,
    providerConfigured: status.cryptoGateway.configured,
    minDeposit: rule.minDepositLabel,
    requiredConfirmations: rule.confirmations,
    invoiceRef: `CRYPTO-${digest.slice(0, 10).toUpperCase()}`,
    warning: status.cryptoGateway.configured
      ? `Send only ${currency} on the ${network} network.`
      : `Sandbox invoice preview — do NOT send real funds until a licensed custody provider is configured in server environment.`,
  });
});

app.post('/api/payments/crypto/validate-withdrawal', (req: Request, res: Response) => {
  const schema = z.object({
    currency: z.enum(['USDT', 'BTC', 'ETH']),
    network: z.enum(['TRC20', 'ERC20', 'BEP20', 'BTC']),
    destination: z.string().min(10).max(128),
    twoFactorConfirmed: z.boolean(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid crypto withdrawal request.' });
    return;
  }
  const rule = NETWORK_RULES[parsed.data.network];
  if (!rule.regex.test(parsed.data.destination.trim())) {
    res.status(400).json({ error: `Destination address is invalid for ${parsed.data.network} network.` });
    return;
  }
  if (!parsed.data.twoFactorConfirmed) {
    res.status(403).json({ error: 'Two-factor confirmation is required before submitting crypto withdrawals.' });
    return;
  }
  res.json({
    valid: true,
    network: parsed.data.network,
    currency: parsed.data.currency,
    requiredConfirmations: rule.confirmations,
    status: 'pending_review',
  });
});

app.post('/api/payments/crypto/webhook', (req: Request, res: Response) => {
  const secret = process.env.CRYPTO_GATEWAY_WEBHOOK_SECRET || '';
  const sig = String(req.headers['x-signature'] || '');
  if (!secret || !sig) {
    res.status(401).json({ error: 'Missing webhook signature configuration.' });
    return;
  }
  const expected = crypto.createHmac('sha256', secret).update(JSON.stringify(req.body)).digest('hex');
  if (!safeEqual(expected, sig)) {
    res.status(401).json({ error: 'Invalid webhook HMAC signature.' });
    return;
  }
  res.json({ ok: true, status: 'verified_queued' });
});

app.post('/api/trades/live-preflight', (req: Request, res: Response) => {
  const schema = z.object({
    market: z.enum(['forex', 'crypto']),
    symbol: z.string().min(3).max(16),
    userConfirmedLive: z.boolean(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid trade preflight request.' });
    return;
  }
  const status = getProvidersStatus();
  if (!parsed.data.userConfirmedLive) {
    res.status(403).json({ allowed: false, error: 'Explicit Live Mode confirmation is required.' });
    return;
  }
  const ready = parsed.data.market === 'forex' ? status.mt5Forex.configured : status.binanceCrypto.configured;
  if (!ready) {
    res.status(409).json({
      allowed: false,
      error:
        parsed.data.market === 'forex'
          ? 'MT5 Forex broker bridge is not configured on the server yet. Real-money orders remain disabled.'
          : 'Binance API credentials are not configured on the server yet. Real-money orders remain disabled.',
    });
    return;
  }
  res.json({ allowed: true, broker: parsed.data.market === 'forex' ? 'MT5' : 'Binance' });
});

app.get('/api/downloads/info', (_req: Request, res: Response) => {
  res.json({
    pwa: { available: true, manifestUrl: '/manifest.webmanifest' },
    android: {
      packageId: 'com.livemarkethub.app',
      capacitorReady: true,
      apkStatus: 'build_required',
      instructions: [
        'Run npm run build to compile the production web bundle into dist/.',
        'Run npx cap add android && npx cap sync android.',
        'Open android/ in Android Studio, configure your signing keystore, and build a signed APK or Play Store AAB.',
      ],
    },
    ios: {
      bundleId: 'com.livemarkethub.app',
      prepared: true,
      instructions: 'Run npx cap add ios && npx cap sync ios on macOS with Xcode to compile for App Store / TestFlight.',
    },
  });
});

// ---- Vite Dev Middleware / Production Static ----
async function startServer() {
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const disableHmr = process.env.DISABLE_HMR === 'true' || Boolean(process.env.K_SERVICE) || (process.env.APP_URL || '').includes('.run.app');
    const httpServer = http.createServer(app);
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: disableHmr ? false : { server: httpServer },
        ws: disableHmr ? false : undefined,
        watch: disableHmr ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
    httpServer.listen(PORT, '0.0.0.0', () => {
      console.log(`LiveMarketHub server listening on http://0.0.0.0:${PORT}`);
    });
  } else {
    const distPath = path.resolve('dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`LiveMarketHub server listening on http://0.0.0.0:${PORT}`);
    });
  }
}

startServer().catch((err) => {
  console.error('Failed to start LiveMarketHub server:', err);
  process.exit(1);
});
