import { useMemo, useState } from 'react';
import { computeBollinger, computeEMA, computeMACD, computeRSI } from '../lib/indicators.ts';
import type { Candle } from '../types/index.ts';
import { formatPrice } from '../types/index.ts';

interface CandlestickChartProps {
  candles: Candle[];
  decimals: number;
  symbol: string;
  showEMA?: boolean;
  showBB?: boolean;
  showRSI?: boolean;
  showMACD?: boolean;
  support?: number;
  resistance?: number;
}

export function CandlestickChart({
  candles,
  decimals,
  symbol,
  showEMA = true,
  showBB = false,
  showRSI = true,
  showMACD = false,
  support,
  resistance,
}: CandlestickChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const computed = useMemo(() => {
    const closes = candles.map((c) => c.close);
    return {
      ema9: computeEMA(closes, 9),
      ema21: computeEMA(closes, 21),
      bb: computeBollinger(closes, 20, 2),
      rsi: computeRSI(closes, 14),
      macd: computeMACD(closes),
    };
  }, [candles]);

  if (!candles.length) {
    return (
      <div className="h-[340px] flex items-center justify-center rounded-xl border border-slate-200 bg-[#F5F5F5] text-sm text-slate-600">
        Loading candle series for {symbol}...
      </div>
    );
  }

  const width = 920;
  const mainH = 260;
  const padL = 10;
  const padR = 76;
  const padT = 16;
  const padB = 22;
  const innerW = width - padL - padR;
  const innerH = mainH - padT - padB;

  const lows = candles.map((c) => c.low);
  const highs = candles.map((c) => c.high);
  let minP = Math.min(...lows);
  let maxP = Math.max(...highs);
  if (showBB) {
    computed.bb.lower.forEach((v) => {
      if (v !== null && v < minP) minP = v;
    });
    computed.bb.upper.forEach((v) => {
      if (v !== null && v > maxP) maxP = v;
    });
  }
  if (support && support > 0 && support < minP) minP = support;
  if (resistance && resistance > 0 && resistance > maxP) maxP = resistance;

  const range = Math.max(maxP - minP, minP * 0.0005 || 1);
  const yPad = range * 0.08;
  const yMin = minP - yPad;
  const yMax = maxP + yPad;
  const yScale = (p: number) => padT + ((yMax - p) / (yMax - yMin)) * innerH;
  const stepX = innerW / candles.length;
  const bodyW = Math.max(2.5, Math.min(10, stepX * 0.62));
  const xAt = (i: number) => padL + i * stepX + stepX / 2;

  const buildPath = (series: Array<number | null>) => {
    let d = '';
    series.forEach((val, i) => {
      if (val === null) return;
      const x = xAt(i);
      const y = yScale(val);
      d += d ? ` L ${x.toFixed(1)} ${y.toFixed(1)}` : `M ${x.toFixed(1)} ${y.toFixed(1)}`;
    });
    return d;
  };

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => yMin + t * (yMax - yMin));
  const activeIdx = hoverIdx !== null && hoverIdx >= 0 && hoverIdx < candles.length ? hoverIdx : candles.length - 1;
  const activeCandle = candles[activeIdx];
  const lastCandle = candles[candles.length - 1];

  const rsiH = 72;
  const rsiY = (val: number) => 8 + ((100 - val) / 100) * (rsiH - 16);
  const rsiPath = (() => {
    let d = '';
    computed.rsi.forEach((v, i) => {
      if (v === null) return;
      const x = xAt(i);
      const y = rsiY(v);
      d += d ? ` L ${x.toFixed(1)} ${y.toFixed(1)}` : `M ${x.toFixed(1)} ${y.toFixed(1)}`;
    });
    return d;
  })();

  const macdH = 72;
  const validHist = computed.macd.histogram.filter((v): v is number => v !== null);
  const maxHist = Math.max(...validHist.map((v) => Math.abs(v)), 0.0001);
  const macdZero = macdH / 2;

  return (
    <div className="w-full select-none">
      {/* Compact OHLC readout bar */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 pb-2.5 text-xs font-mono tabular-nums text-slate-600">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-sans font-semibold text-slate-900">{symbol}</span>
          <span>O <span className="text-slate-900">{formatPrice(activeCandle.open, decimals)}</span></span>
          <span>H <span className="text-emerald-700">{formatPrice(activeCandle.high, decimals)}</span></span>
          <span>L <span className="text-red-700">{formatPrice(activeCandle.low, decimals)}</span></span>
          <span>C <span className={activeCandle.close >= activeCandle.open ? 'text-emerald-700 font-medium' : 'text-red-700 font-medium'}>{formatPrice(activeCandle.close, decimals)}</span></span>
        </div>
        {showEMA && (
          <div className="flex items-center gap-3">
            <span className="text-blue-700">EMA 9: {computed.ema9[activeIdx] ? formatPrice(computed.ema9[activeIdx] as number, decimals) : '—'}</span>
            <span className="text-amber-700">EMA 21: {computed.ema21[activeIdx] ? formatPrice(computed.ema21[activeIdx] as number, decimals) : '—'}</span>
          </div>
        )}
      </div>

      {/* Main candlestick SVG */}
      <div className="relative overflow-hidden rounded-lg border border-slate-200 bg-white">
        <svg
          viewBox={`0 0 ${width} ${mainH}`}
          className="w-full h-[240px] sm:h-[290px] block"
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const relX = ((e.clientX - rect.left) / rect.width) * width;
            const idx = Math.floor((relX - padL) / stepX);
            if (idx >= 0 && idx < candles.length) setHoverIdx(idx);
          }}
          onMouseLeave={() => setHoverIdx(null)}
        >
          {/* Grid lines */}
          {yTicks.map((tick, idx) => {
            const y = yScale(tick);
            return (
              <g key={idx}>
                <line x1={padL} x2={width - padR} y1={y} y2={y} stroke="#E2E8F0" strokeDasharray="3 4" />
                <text x={width - padR + 8} y={y + 4} fill="#475569" fontSize="10" fontFamily="JetBrains Mono, monospace">
                  {formatPrice(tick, decimals)}
                </text>
              </g>
            );
          })}

          {/* Support & Resistance */}
          {support && support > 0 && (
            <line
              x1={padL}
              x2={width - padR}
              y1={yScale(support)}
              y2={yScale(support)}
              stroke="rgba(5,150,105,0.55)"
              strokeDasharray="6 4"
            />
          )}
          {resistance && resistance > 0 && (
            <line
              x1={padL}
              x2={width - padR}
              y1={yScale(resistance)}
              y2={yScale(resistance)}
              stroke="rgba(220,38,38,0.55)"
              strokeDasharray="6 4"
            />
          )}

          {/* Bollinger Bands */}
          {showBB && (
            <>
              <path d={buildPath(computed.bb.upper)} fill="none" stroke="rgba(100,116,139,0.5)" strokeWidth="1" strokeDasharray="4 3" />
              <path d={buildPath(computed.bb.middle)} fill="none" stroke="rgba(100,116,139,0.35)" strokeWidth="1" />
              <path d={buildPath(computed.bb.lower)} fill="none" stroke="rgba(100,116,139,0.5)" strokeWidth="1" strokeDasharray="4 3" />
            </>
          )}

          {/* Candles */}
          {candles.map((c, i) => {
            const x = xAt(i);
            const bullish = c.close >= c.open;
            const color = bullish ? '#059669' : '#DC2626';
            const top = yScale(Math.max(c.open, c.close));
            const bot = yScale(Math.min(c.open, c.close));
            const h = Math.max(1.5, bot - top);
            return (
              <g key={c.time + '-' + i}>
                <line x1={x} x2={x} y1={yScale(c.high)} y2={yScale(c.low)} stroke={color} strokeWidth="1.2" />
                <rect x={x - bodyW / 2} y={top} width={bodyW} height={h} fill={color} rx="0.8" />
              </g>
            );
          })}

          {/* EMA overlays */}
          {showEMA && (
            <>
              <path d={buildPath(computed.ema9)} fill="none" stroke="#2563EB" strokeWidth="1.6" />
              <path d={buildPath(computed.ema21)} fill="none" stroke="#D97706" strokeWidth="1.6" />
            </>
          )}

          {/* Current price reference line */}
          <line
            x1={padL}
            x2={width - padR}
            y1={yScale(lastCandle.close)}
            y2={yScale(lastCandle.close)}
            stroke={lastCandle.close >= lastCandle.open ? 'rgba(5,150,105,0.6)' : 'rgba(220,38,38,0.6)'}
            strokeDasharray="2 3"
          />
          <rect
            x={width - padR + 2}
            y={yScale(lastCandle.close) - 9}
            width={70}
            height={18}
            rx={3}
            fill={lastCandle.close >= lastCandle.open ? '#059669' : '#DC2626'}
          />
          <text
            x={width - padR + 37}
            y={yScale(lastCandle.close) + 3.5}
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="9.5"
            fontWeight="600"
            fontFamily="JetBrains Mono, monospace"
          >
            {formatPrice(lastCandle.close, decimals)}
          </text>

          {/* Hover crosshair */}
          {hoverIdx !== null && (
            <line
              x1={xAt(hoverIdx)}
              x2={xAt(hoverIdx)}
              y1={padT}
              y2={mainH - padB}
              stroke="rgba(15,23,42,0.35)"
              strokeDasharray="2 2"
            />
          )}
        </svg>

        {/* RSI 14 Sub-pane */}
        {showRSI && (
          <div className="border-t border-slate-200 bg-[#FAFAFA] px-1">
            <div className="flex items-center justify-between px-2 pt-1.5 text-[11px] font-mono tabular-nums text-slate-500">
              <span>RSI 14</span>
              <span className="text-slate-900 font-medium">
                {computed.rsi[activeIdx] !== null ? (computed.rsi[activeIdx] as number).toFixed(1) : '—'}
              </span>
            </div>
            <svg viewBox={`0 0 ${width} ${rsiH}`} className="w-full h-[58px] block">
              <line x1={padL} x2={width - padR} y1={rsiY(70)} y2={rsiY(70)} stroke="rgba(220,38,38,0.35)" strokeDasharray="3 3" />
              <line x1={padL} x2={width - padR} y1={rsiY(30)} y2={rsiY(30)} stroke="rgba(5,150,105,0.35)" strokeDasharray="3 3" />
              <path d={rsiPath} fill="none" stroke="#2563EB" strokeWidth="1.5" />
              <text x={width - padR + 8} y={rsiY(70) + 3} fill="#64748B" fontSize="9" fontFamily="JetBrains Mono, monospace">70</text>
              <text x={width - padR + 8} y={rsiY(30) + 3} fill="#64748B" fontSize="9" fontFamily="JetBrains Mono, monospace">30</text>
            </svg>
          </div>
        )}

        {/* MACD Sub-pane */}
        {showMACD && (
          <div className="border-t border-slate-200 bg-[#FAFAFA] px-1">
            <div className="flex items-center justify-between px-2 pt-1.5 text-[11px] font-mono tabular-nums text-slate-500">
              <span>MACD (12, 26, 9)</span>
              <span className="text-slate-900 font-medium">
                {computed.macd.histogram[activeIdx] !== null ? (computed.macd.histogram[activeIdx] as number).toFixed(decimals > 3 ? 5 : 2) : '—'}
              </span>
            </div>
            <svg viewBox={`0 0 ${width} ${macdH}`} className="w-full h-[58px] block">
              <line x1={padL} x2={width - padR} y1={macdZero} y2={macdZero} stroke="#CBD5E1" />
              {computed.macd.histogram.map((h, i) => {
                if (h === null) return null;
                const barH = Math.min(macdZero - 4, (Math.abs(h) / maxHist) * (macdZero - 6));
                const y = h >= 0 ? macdZero - barH : macdZero;
                return (
                  <rect
                    key={i}
                    x={xAt(i) - bodyW / 2}
                    y={y}
                    width={bodyW}
                    height={Math.max(1, barH)}
                    fill={h >= 0 ? 'rgba(5,150,105,0.8)' : 'rgba(220,38,38,0.8)'}
                  />
                );
              })}
            </svg>
          </div>
        )}
      </div>
    </div>
  );
}
