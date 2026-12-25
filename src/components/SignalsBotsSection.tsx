import { useState } from 'react';
import { Bot, Play, Pause, Trash2, TrendingUp, BarChart2, AlertCircle } from 'lucide-react';
import type { BacktestResult, MarketQuote, SignalReport, TradingBot, TradingMode } from '../types/index.ts';
import { formatMinorUnits, formatPrice, toMinorUnits } from '../types/index.ts';
import { createBotRecord, deleteBotRecord, toggleBotStatus } from '../lib/firestoreService.ts';

interface SignalsBotsProps {
  tab: 'signals' | 'bots';
  uid: string;
  tradingMode: TradingMode;
  signals: SignalReport[];
  bots: TradingBot[];
  forex: MarketQuote[];
  crypto: MarketQuote[];
  onRefresh: () => Promise<void>;
  onSelectSymbolToTrade: (market: 'forex' | 'crypto', symbol: string) => void;
}

export function SignalsBotsSection({
  tab,
  uid,
  tradingMode,
  signals,
  bots,
  forex,
  crypto,
  onRefresh,
  onSelectSymbolToTrade,
}: SignalsBotsProps) {
  const [marketFilter, setMarketFilter] = useState<'all' | 'forex' | 'crypto'>('all');
  const [btSymbol, setBtSymbol] = useState('BTCUSDT');
  const [btResult, setBtResult] = useState<BacktestResult | null>(null);
  const [btLoading, setBtLoading] = useState(false);

  const [botName, setBotName] = useState('EUR/USD Momentum Bot');
  const [botMarket, setBotMarket] = useState<'forex' | 'crypto'>('forex');
  const [botSymbol, setBotSymbol] = useState('EURUSD');
  const [botStrategy, setBotStrategy] = useState<TradingBot['strategy']>('ema_rsi_crossover');
  const [botAlloc, setBotAlloc] = useState('1000');
  const [botRiskBps, setBotRiskBps] = useState('100');
  const [botSlBps, setBotSlBps] = useState('150');
  const [botTpBps, setBotTpBps] = useState('300');
  const [botFeedback, setBotFeedback] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const visibleSignals = signals.filter((s) => marketFilter === 'all' || s.market === marketFilter);

  const runBacktest = async () => {
    setBtLoading(true);
    try {
      const res = await fetch(`/api/signals/backtest?symbol=${encodeURIComponent(btSymbol)}&interval=1h`);
      const json = (await res.json()) as BacktestResult;
      setBtResult(json);
    } finally {
      setBtLoading(false);
    }
  };

  const handleCreateBot = async (e: React.FormEvent) => {
    e.preventDefault();
    setBotFeedback(null);
    const maxAllocationMinor = toMinorUnits(botAlloc, 'USD');
    if (maxAllocationMinor <= 0) {
      setBotFeedback('Enter a valid allocation in USD.');
      return;
    }
    setBusy(true);
    try {
      await createBotRecord({
        userId: uid,
        name: botName.trim() || 'Strategy Bot',
        market: botMarket,
        symbol: botSymbol,
        mode: 'demo',
        strategy: botStrategy,
        maxAllocationMinor,
        riskPerTradeBps: Math.max(10, Math.min(1000, Number(botRiskBps) || 100)),
        stopLossBps: Math.max(10, Math.min(2000, Number(botSlBps) || 150)),
        takeProfitBps: Math.max(10, Math.min(5000, Number(botTpBps) || 300)),
        status: 'paused',
      });
      await onRefresh();
      setBotFeedback('Bot created in virtual Demo Mode (paused by default for safety).');
    } catch (err) {
      setBotFeedback(err instanceof Error ? err.message : 'Unable to create bot.');
    } finally {
      setBusy(false);
    }
  };

  if (tab === 'signals') {
    const eqCurve = btResult?.equityCurve || [];
    const eqMin = eqCurve.length ? Math.min(...eqCurve.map((p) => p.equity)) : 9500;
    const eqMax = eqCurve.length ? Math.max(...eqCurve.map((p) => p.equity)) : 10500;
    const eqRange = Math.max(1, eqMax - eqMin);
    const eqPath = eqCurve
      .map((p, i) => {
        const x = eqCurve.length > 1 ? (i / (eqCurve.length - 1)) * 420 : 0;
        const y = 10 + ((eqMax - p.equity) / eqRange) * 90;
        return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ');

    return (
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-xl font-bold text-[#0F172A]">AI-Assisted Technical Signals</h2>
            <p className="text-xs text-slate-600">
              Transparent rule-based engine evaluating EMA 9/21, RSI 14, MACD, Bollinger Bands, ATR volatility, and S/R levels.
            </p>
          </div>
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1">
            {(['all', 'forex', 'crypto'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setMarketFilter(f)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize cursor-pointer ${marketFilter === f ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-[#0F172A]'}`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visibleSignals.map((sig) => {
            const dec = sig.symbol.includes('JPY') ? 3 : sig.market === 'forex' ? 5 : sig.symbol === 'XRPUSDT' ? 4 : 2;
            const actionColor = sig.action === 'BUY' ? 'text-emerald-700' : sig.action === 'SELL' ? 'text-red-700' : 'text-amber-700';
            return (
              <div key={sig.symbol} className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4 shadow-xs">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-display text-base font-bold text-[#0F172A]">{sig.displaySymbol}</h3>
                      <p className="text-[11px] text-slate-500 capitalize">
                        {sig.market} · {sig.trend} trend · ATR {sig.volatilityPct.toFixed(2)}%
                      </p>
                    </div>
                    <div className="text-right">
                      <div className={`font-mono text-sm font-bold ${actionColor}`}>{sig.action}</div>
                      <div className="text-[11px] font-mono text-slate-600 tabular-nums">{sig.confidence}% aligned</div>
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-3 gap-2 rounded-lg border border-slate-200 bg-[#F5F5F5] p-3 font-mono text-[11px] tabular-nums">
                    <div>
                      <div className="font-sans text-slate-500">Entry</div>
                      <div className="mt-0.5 font-semibold text-[#0F172A]">{formatPrice(sig.entryPrice, dec)}</div>
                    </div>
                    <div>
                      <div className="font-sans text-slate-500">Stop Loss</div>
                      <div className="mt-0.5 font-semibold text-red-700">{formatPrice(sig.stopLoss, dec)}</div>
                    </div>
                    <div>
                      <div className="font-sans text-slate-500">Take Profit</div>
                      <div className="mt-0.5 font-semibold text-emerald-700">{formatPrice(sig.takeProfit, dec)}</div>
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-3 gap-2 text-[11px] font-mono tabular-nums text-slate-600">
                    <span>EMA9: {formatPrice(sig.indicators.ema9, dec)}</span>
                    <span>RSI: {sig.indicators.rsi14.toFixed(1)}</span>
                    <span>R/R: 1:{sig.riskRewardRatio.toFixed(1)}</span>
                  </div>

                  <p className="mt-3 text-xs leading-relaxed text-slate-700">{sig.explanation}</p>
                </div>

                <div className="flex items-center justify-between border-t border-slate-200 pt-3">
                  <span className="text-[11px] text-slate-500">
                    {sig.source === 'binance_live' ? 'Binance 1h' : 'FX Reference'}
                  </span>
                  <button
                    type="button"
                    onClick={() => onSelectSymbolToTrade(sig.market, sig.symbol)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
                  >
                    <TrendingUp className="w-3.5 h-3.5" />
                    <span>Open Chart</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2.5">
              <BarChart2 className="w-5 h-5 text-blue-600" />
              <div>
                <h3 className="font-display text-base font-bold text-[#0F172A]">Historical Strategy Backtester</h3>
                <p className="text-xs text-slate-600">Evaluate EMA 9/21 + RSI 14 rules across 120 candles with 8 bps round-trip fees.</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={btSymbol}
                onChange={(e) => setBtSymbol(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-[#0F172A]"
              >
                {[...crypto, ...forex].map((q) => (
                  <option key={q.symbol} value={q.symbol}>{q.displaySymbol}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={runBacktest}
                disabled={btLoading}
                className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
              >
                {btLoading ? 'Running...' : 'Run Backtest'}
              </button>
            </div>
          </div>

          {btResult && (
            <div className="mt-5 grid gap-5 lg:grid-cols-12">
              <div className="lg:col-span-5 grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-lg border border-slate-200 bg-[#F5F5F5] p-3.5">
                  <div className="text-slate-600">Net Return</div>
                  <div className={`mt-1 font-mono text-lg font-semibold tabular-nums ${btResult.netReturnPct >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>
                    {btResult.netReturnPct >= 0 ? '+' : ''}{btResult.netReturnPct.toFixed(2)}%
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-[#F5F5F5] p-3.5">
                  <div className="text-slate-600">Win Rate</div>
                  <div className="mt-1 font-mono text-lg font-semibold text-[#0F172A] tabular-nums">{btResult.winRatePct.toFixed(1)}%</div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-[#F5F5F5] p-3.5">
                  <div className="text-slate-600">Profit Factor</div>
                  <div className="mt-1 font-mono text-lg font-semibold text-[#0F172A] tabular-nums">{btResult.profitFactor.toFixed(2)}</div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-[#F5F5F5] p-3.5">
                  <div className="text-slate-600">Max Drawdown</div>
                  <div className="mt-1 font-mono text-lg font-semibold text-red-700 tabular-nums">{btResult.maxDrawdownPct.toFixed(2)}%</div>
                </div>
              </div>
              <div className="lg:col-span-7 rounded-lg border border-slate-200 bg-[#FAFAFA] p-4">
                <div className="text-xs text-slate-600 mb-2">Simulated Equity Curve ($10,000 start · {btResult.totalTrades} trades)</div>
                <svg viewBox="0 0 420 110" className="w-full h-[110px]">
                  <path d={eqPath} fill="none" stroke={btResult.netReturnPct >= 0 ? '#059669' : '#DC2626'} strokeWidth="2.2" />
                </svg>
              </div>
            </div>
          )}

          <p className="mt-4 flex items-center gap-1.5 text-[11px] text-slate-500">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>Signals and backtests never guarantee profits. Always apply strict stop-loss sizing.</span>
          </p>
        </div>
      </div>
    );
  }

  const availablePairs = botMarket === 'forex' ? forex : crypto;
  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex items-center gap-2 text-blue-700">
          <Bot className="w-5 h-5" />
          <h2 className="font-display text-lg font-bold text-[#0F172A]">Create Strategy Bot</h2>
        </div>
        <p className="mt-1 text-xs text-slate-600">
          Automated bots run strictly in virtual Demo Mode until broker execution credentials are verified.
        </p>

        {tradingMode === 'live' && (
          <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            Live automated execution is currently disabled. New bots are safely locked to Demo Mode.
          </div>
        )}
        {botFeedback && (
          <div className="mt-3 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-900">{botFeedback}</div>
        )}

        <form onSubmit={handleCreateBot} className="mt-4 space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-slate-700">Bot Name</label>
            <input type="text" value={botName} onChange={(e) => setBotName(e.target.value)} required className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F172A]" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700">Market</label>
              <select
                value={botMarket}
                onChange={(e) => {
                  const m = e.target.value as 'forex' | 'crypto';
                  setBotMarket(m);
                  setBotSymbol(m === 'forex' ? 'EURUSD' : 'BTCUSDT');
                }}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F172A]"
              >
                <option value="forex">Forex</option>
                <option value="crypto">Crypto</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Pair</label>
              <select value={botSymbol} onChange={(e) => setBotSymbol(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F172A]">
                {availablePairs.map((p) => (
                  <option key={p.symbol} value={p.symbol}>{p.displaySymbol}</option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Strategy Rule Set</label>
            <select value={botStrategy} onChange={(e) => setBotStrategy(e.target.value as TradingBot['strategy'])} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F172A]">
              <option value="ema_rsi_crossover">EMA 9/21 + RSI 14 Crossover</option>
              <option value="macd_momentum">MACD Histogram Momentum</option>
              <option value="bollinger_reversion">Bollinger Band Mean Reversion</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700">Max Allocation (USD)</label>
              <input type="number" min="50" value={botAlloc} onChange={(e) => setBotAlloc(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-[#0F172A]" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Risk / Trade (bps)</label>
              <input type="number" min="10" max="1000" value={botRiskBps} onChange={(e) => setBotRiskBps(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-[#0F172A]" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700">Stop Loss (bps)</label>
              <input type="number" min="10" max="2000" value={botSlBps} onChange={(e) => setBotSlBps(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-[#0F172A]" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Take Profit (bps)</label>
              <input type="number" min="10" max="5000" value={botTpBps} onChange={(e) => setBotTpBps(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-[#0F172A]" />
            </div>
          </div>
          <button type="submit" disabled={busy} className="w-full rounded-lg bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer">
            Deploy Demo Bot
          </button>
        </form>
      </div>

      <div className="lg:col-span-7 space-y-4">
        <h3 className="font-display text-base font-bold text-[#0F172A]">Configured Bots ({bots.length})</h3>
        {bots.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 shadow-xs">
            No trading bots configured yet. Create a strategy bot to automate rule monitoring in Demo Mode.
          </div>
        ) : (
          bots.map((bot) => (
            <div key={bot.id} className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between shadow-xs">
              <div className="space-y-1">
                <div className="flex items-center gap-2.5">
                  <span className="font-display text-base font-semibold text-[#0F172A]">{bot.name}</span>
                  <span className={`text-xs font-semibold ${bot.status === 'active' ? 'text-emerald-700' : 'text-amber-700'}`}>
                    {bot.status}
                  </span>
                </div>
                <div className="text-xs text-slate-600">
                  {bot.symbol} · {bot.strategy.replace(/_/g, ' ')} · Demo Mode
                </div>
                <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                  Cap {formatMinorUnits(bot.maxAllocationMinor, 'USD')} · Risk {bot.riskPerTradeBps / 100}% · SL {bot.stopLossBps / 100}% · TP {bot.takeProfitBps / 100}%
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await toggleBotStatus(bot.id, bot.status === 'active' ? 'paused' : 'active');
                    await onRefresh();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-slate-100 cursor-pointer"
                >
                  {bot.status === 'active' ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  <span>{bot.status === 'active' ? 'Pause' : 'Start'}</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await deleteBotRecord(bot.id);
                    await onRefresh();
                  }}
                  className="rounded-lg border border-red-200 bg-red-50 p-1.5 text-red-700 hover:bg-red-100 cursor-pointer"
                  aria-label="Delete bot"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
