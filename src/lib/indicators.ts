import type { BacktestResult, Candle, MarketType, SignalReport } from '../types/index.ts';

export function computeEMA(values: number[], period: number): Array<number | null> {
  const result: Array<number | null> = new Array(values.length).fill(null);
  if (values.length < period || period <= 0) return result;
  const k = 2 / (period + 1);
  let sum = 0;
  for (let i = 0; i < period; i++) sum += values[i];
  let ema = sum / period;
  result[period - 1] = ema;
  for (let i = period; i < values.length; i++) {
    ema = values[i] * k + ema * (1 - k);
    result[i] = ema;
  }
  return result;
}

export function computeRSI(values: number[], period = 14): Array<number | null> {
  const result: Array<number | null> = new Array(values.length).fill(null);
  if (values.length <= period) return result;
  let gainSum = 0;
  let lossSum = 0;
  for (let i = 1; i <= period; i++) {
    const diff = values[i] - values[i - 1];
    if (diff >= 0) gainSum += diff;
    else lossSum += Math.abs(diff);
  }
  let avgGain = gainSum / period;
  let avgLoss = lossSum / period;
  result[period] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  for (let i = period + 1; i < values.length; i++) {
    const diff = values[i] - values[i - 1];
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? Math.abs(diff) : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    result[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  }
  return result;
}

export function computeMACD(values: number[]): {
  macd: Array<number | null>;
  signal: Array<number | null>;
  histogram: Array<number | null>;
} {
  const ema12 = computeEMA(values, 12);
  const ema26 = computeEMA(values, 26);
  const macd: Array<number | null> = values.map((_, i) =>
    ema12[i] !== null && ema26[i] !== null ? (ema12[i] as number) - (ema26[i] as number) : null
  );
  const validMacd: number[] = [];
  const validIndices: number[] = [];
  macd.forEach((v, i) => {
    if (v !== null) {
      validMacd.push(v);
      validIndices.push(i);
    }
  });
  const signalCompact = computeEMA(validMacd, 9);
  const signal: Array<number | null> = new Array(values.length).fill(null);
  const histogram: Array<number | null> = new Array(values.length).fill(null);
  validIndices.forEach((origIdx, j) => {
    const sig = signalCompact[j];
    if (sig !== null && macd[origIdx] !== null) {
      signal[origIdx] = sig;
      histogram[origIdx] = (macd[origIdx] as number) - sig;
    }
  });
  return { macd, signal, histogram };
}

export function computeBollinger(
  values: number[],
  period = 20,
  mult = 2
): {
  upper: Array<number | null>;
  middle: Array<number | null>;
  lower: Array<number | null>;
} {
  const upper: Array<number | null> = new Array(values.length).fill(null);
  const middle: Array<number | null> = new Array(values.length).fill(null);
  const lower: Array<number | null> = new Array(values.length).fill(null);
  for (let i = period - 1; i < values.length; i++) {
    let sum = 0;
    for (let j = i - period + 1; j <= i; j++) sum += values[j];
    const mean = sum / period;
    let varSum = 0;
    for (let j = i - period + 1; j <= i; j++) varSum += (values[j] - mean) ** 2;
    const std = Math.sqrt(varSum / period);
    middle[i] = mean;
    upper[i] = mean + mult * std;
    lower[i] = mean - mult * std;
  }
  return { upper, middle, lower };
}

export function computeATR(candles: Candle[], period = 14): number {
  if (candles.length < period + 1) return 0;
  const trs: number[] = [];
  for (let i = 1; i < candles.length; i++) {
    const cur = candles[i];
    const prev = candles[i - 1];
    const tr = Math.max(
      cur.high - cur.low,
      Math.abs(cur.high - prev.close),
      Math.abs(cur.low - prev.close)
    );
    trs.push(tr);
  }
  const slice = trs.slice(-period);
  return slice.reduce((a, b) => a + b, 0) / slice.length;
}

export function computeSupportResistance(candles: Candle[], lookback = 30): {
  support: number;
  resistance: number;
} {
  const recent = candles.slice(-lookback);
  if (recent.length === 0) return { support: 0, resistance: 0 };
  const lows = recent.map((c) => c.low);
  const highs = recent.map((c) => c.high);
  return {
    support: Math.min(...lows),
    resistance: Math.max(...highs),
  };
}

export function evaluateRuleBasedSignal(
  symbol: string,
  displaySymbol: string,
  market: MarketType,
  candles: Candle[],
  source: string
): SignalReport {
  const closes = candles.map((c) => c.close);
  const n = closes.length - 1;
  const lastPrice = closes[n] ?? 0;

  const ema9Series = computeEMA(closes, 9);
  const ema21Series = computeEMA(closes, 21);
  const rsiSeries = computeRSI(closes, 14);
  const macdObj = computeMACD(closes);
  const bbObj = computeBollinger(closes, 20, 2);
  const atr14 = computeATR(candles, 14);
  const { support, resistance } = computeSupportResistance(candles, Math.min(30, candles.length));

  const ema9 = ema9Series[n] ?? lastPrice;
  const ema21 = ema21Series[n] ?? lastPrice;
  const rsi14 = rsiSeries[n] ?? 50;
  const macd = macdObj.macd[n] ?? 0;
  const macdSignal = macdObj.signal[n] ?? 0;
  const macdHistogram = macdObj.histogram[n] ?? 0;
  const bbUpper = bbObj.upper[n] ?? lastPrice;
  const bbMiddle = bbObj.middle[n] ?? lastPrice;
  const bbLower = bbObj.lower[n] ?? lastPrice;

  const volatilityPct = lastPrice > 0 ? (atr14 / lastPrice) * 100 : 0;
  const rulesTriggered: string[] = [];
  let bullScore = 0;
  let bearScore = 0;

  if (ema9 > ema21) {
    bullScore += 2;
    rulesTriggered.push('EMA 9 above EMA 21 (short-term bullish trend)');
  } else if (ema9 < ema21) {
    bearScore += 2;
    rulesTriggered.push('EMA 9 below EMA 21 (short-term bearish trend)');
  }

  if (rsi14 < 35) {
    bullScore += 2;
    rulesTriggered.push(`RSI 14 oversold at ${rsi14.toFixed(1)}`);
  } else if (rsi14 > 65) {
    bearScore += 2;
    rulesTriggered.push(`RSI 14 overbought at ${rsi14.toFixed(1)}`);
  } else if (rsi14 >= 50 && rsi14 <= 65) {
    bullScore += 1;
    rulesTriggered.push(`RSI 14 constructive momentum (${rsi14.toFixed(1)})`);
  } else {
    bearScore += 1;
    rulesTriggered.push(`RSI 14 soft momentum (${rsi14.toFixed(1)})`);
  }

  if (macdHistogram > 0 && macd > macdSignal) {
    bullScore += 2;
    rulesTriggered.push('MACD histogram positive above signal line');
  } else if (macdHistogram < 0 && macd < macdSignal) {
    bearScore += 2;
    rulesTriggered.push('MACD histogram negative below signal line');
  }

  if (lastPrice <= bbLower * 1.003) {
    bullScore += 1;
    rulesTriggered.push('Price testing lower Bollinger Band');
  } else if (lastPrice >= bbUpper * 0.997) {
    bearScore += 1;
    rulesTriggered.push('Price testing upper Bollinger Band');
  }

  const spreadToSupport = lastPrice > 0 ? Math.abs(lastPrice - support) / lastPrice : 1;
  const spreadToResistance = lastPrice > 0 ? Math.abs(resistance - lastPrice) / lastPrice : 1;
  if (spreadToSupport < 0.008) {
    bullScore += 1;
    rulesTriggered.push('Near recent 30-period support zone');
  } else if (spreadToResistance < 0.008) {
    bearScore += 1;
    rulesTriggered.push('Near recent 30-period resistance zone');
  }

  const maxScore = 8;
  const net = bullScore - bearScore;
  const action: 'BUY' | 'SELL' | 'HOLD' = net >= 2 ? 'BUY' : net <= -2 ? 'SELL' : 'HOLD';
  const trend: 'bullish' | 'bearish' | 'ranging' =
    ema9 > ema21 * 1.0005 ? 'bullish' : ema9 < ema21 * 0.9995 ? 'bearish' : 'ranging';
  const confidence = Math.round(Math.min(92, Math.max(38, (Math.max(bullScore, bearScore) / maxScore) * 90 + 10)));

  const riskUnit = atr14 > 0 ? atr14 * 1.5 : lastPrice * 0.01;
  const stopLoss =
    action === 'SELL' ? lastPrice + riskUnit : Math.max(0, lastPrice - riskUnit);
  const takeProfit =
    action === 'SELL' ? Math.max(0, lastPrice - riskUnit * 2) : lastPrice + riskUnit * 2;
  const riskRewardRatio = 2.0;

  const explanation =
    action === 'BUY'
      ? `Rule-based engine favors long bias (${bullScore}/${maxScore} bullish points). EMA9 leads EMA21 with supportive RSI/MACD alignment. Risk is anchored at 1.5× ATR (${volatilityPct.toFixed(2)}% volatility).`
      : action === 'SELL'
        ? `Rule-based engine favors short bias (${bearScore}/${maxScore} bearish points). Downside momentum confirmed by moving average and oscillator checks. Risk is anchored at 1.5× ATR (${volatilityPct.toFixed(2)}% volatility).`
        : `Mixed indicator alignment (${bullScore} bullish vs ${bearScore} bearish points). Waiting for clearer crossover confirmation before entering risk.`;

  return {
    symbol,
    displaySymbol,
    market,
    action,
    entryPrice: lastPrice,
    stopLoss,
    takeProfit,
    riskRewardRatio,
    confidence,
    trend,
    volatilityPct,
    indicators: {
      ema9,
      ema21,
      rsi14,
      macd,
      macdSignal,
      macdHistogram,
      bbUpper,
      bbMiddle,
      bbLower,
      support,
      resistance,
      atr14,
    },
    explanation,
    rulesTriggered,
    generatedAt: Date.now(),
    source,
  };
}

export function runStrategyBacktest(symbol: string, candles: Candle[]): BacktestResult {
  const closes = candles.map((c) => c.close);
  const ema9 = computeEMA(closes, 9);
  const ema21 = computeEMA(closes, 21);
  const rsi14 = computeRSI(closes, 14);

  let equity = 10000;
  let peak = equity;
  let maxDrawdownPct = 0;
  let position: { side: 'BUY' | 'SELL'; entry: number; time: number } | null = null;
  const trades: BacktestResult['trades'] = [];
  const equityCurve: BacktestResult['equityCurve'] = [];

  for (let i = 22; i < candles.length; i++) {
    const e9 = ema9[i];
    const e21 = ema21[i];
    const prevE9 = ema9[i - 1];
    const prevE21 = ema21[i - 1];
    const r = rsi14[i];
    const price = closes[i];
    if (e9 === null || e21 === null || prevE9 === null || prevE21 === null || r === null) continue;

    const bullCross = prevE9 <= prevE21 && e9 > e21 && r < 68;
    const bearCross = prevE9 >= prevE21 && e9 < e21 && r > 32;

    if (position) {
      const shouldClose =
        (position.side === 'BUY' && (bearCross || r > 74)) ||
        (position.side === 'SELL' && (bullCross || r < 26));
      if (shouldClose || i === candles.length - 1) {
        const rawRet =
          position.side === 'BUY'
            ? (price - position.entry) / position.entry
            : (position.entry - price) / position.entry;
        const netRet = rawRet - 0.0008; // 8 bps estimated round-trip fee
        equity = equity * (1 + netRet);
        trades.push({
          time: candles[i].time,
          side: position.side,
          entry: position.entry,
          exit: price,
          returnPct: netRet * 100,
        });
        position = null;
      }
    }

    if (!position && i < candles.length - 1) {
      if (bullCross) position = { side: 'BUY', entry: price, time: candles[i].time };
      else if (bearCross) position = { side: 'SELL', entry: price, time: candles[i].time };
    }

    if (equity > peak) peak = equity;
    const dd = ((peak - equity) / peak) * 100;
    if (dd > maxDrawdownPct) maxDrawdownPct = dd;
    equityCurve.push({ time: candles[i].time, equity: Number(equity.toFixed(2)) });
  }

  const wins = trades.filter((t) => t.returnPct > 0);
  const losses = trades.filter((t) => t.returnPct <= 0);
  const grossWin = wins.reduce((a, b) => a + b.returnPct, 0);
  const grossLoss = Math.abs(losses.reduce((a, b) => a + b.returnPct, 0));

  return {
    symbol,
    totalCandles: candles.length,
    totalTrades: trades.length,
    wins: wins.length,
    losses: losses.length,
    winRatePct: trades.length ? (wins.length / trades.length) * 100 : 0,
    profitFactor: grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? 3.0 : 0,
    maxDrawdownPct,
    netReturnPct: ((equity - 10000) / 10000) * 100,
    equityCurve,
    trades: trades.slice(-15).reverse(),
  };
}
