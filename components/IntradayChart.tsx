'use client';

import React, { useState } from 'react';
import type { CandlePoint } from '@/lib/trading/types';

interface IntradayChartProps {
  candles: CandlePoint[];
  vwap: number;
  stopLoss: number;
  targetPrice: number;
  currency: 'USD' | 'INR';
}

export default function IntradayChart({
  candles,
  vwap,
  stopLoss,
  targetPrice,
  currency,
}: IntradayChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const symbol = currency === 'INR' ? '₹' : '$';

  if (candles.length === 0) {
    return (
      <div className="h-56 flex items-center justify-center border border-slate-200 rounded-lg bg-slate-50 text-sm text-slate-500">
        No intraday candles available for this symbol.
      </div>
    );
  }

  const width = 680;
  const height = 220;
  const padLeft = 16;
  const padRight = 64;
  const padTop = 14;
  const padBottom = 26;

  const prices = candles.flatMap((c) => [c.high, c.low]);
  prices.push(vwap, stopLoss, targetPrice);
  const minPrice = Math.min(...prices);
  const maxPrice = Math.max(...prices);
  const range = Math.max(maxPrice - minPrice, 0.5);

  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;

  const toX = (idx: number) =>
    padLeft + (idx / Math.max(1, candles.length - 1)) * chartW;
  const toY = (price: number) =>
    padTop + ((maxPrice - price) / range) * chartH;

  const linePath = candles
    .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${toX(idx).toFixed(1)} ${toY(c.close).toFixed(1)}`)
    .join(' ');

  const areaPath = `${linePath} L ${toX(candles.length - 1).toFixed(1)} ${(padTop + chartH).toFixed(1)} L ${toX(0).toFixed(1)} ${(padTop + chartH).toFixed(1)} Z`;

  const activeCandle = hoverIdx !== null ? candles[hoverIdx] : candles[candles.length - 1];

  return (
    <div className="border border-slate-200 rounded-lg bg-white p-3">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 text-xs text-slate-600">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums">
          <span className="font-semibold text-slate-900 whitespace-nowrap">{activeCandle.time}</span>
          <span className="whitespace-nowrap">O {symbol}{activeCandle.open.toFixed(2)}</span>
          <span className="whitespace-nowrap">H {symbol}{activeCandle.high.toFixed(2)}</span>
          <span className="whitespace-nowrap">L {symbol}{activeCandle.low.toFixed(2)}</span>
          <span className="font-medium text-slate-900 whitespace-nowrap">C {symbol}{activeCandle.close.toFixed(2)}</span>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 tabular-nums">
          <span className="text-sky-700 whitespace-nowrap">VWAP {symbol}{vwap.toFixed(2)}</span>
          <span className="text-red-600 whitespace-nowrap">Stop {symbol}{stopLoss.toFixed(2)}</span>
          <span className="text-emerald-700 whitespace-nowrap">2R Target {symbol}{targetPrice.toFixed(2)}</span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-52 overflow-visible select-none"
        role="img"
        aria-label="Intraday price chart with VWAP, stop loss, and target levels"
        onMouseLeave={() => setHoverIdx(null)}
      >
        {/* Horizontal gridlines */}
        {[0, 0.25, 0.5, 0.75, 1].map((t) => {
          const y = padTop + t * chartH;
          const labelPrice = maxPrice - t * range;
          return (
            <g key={t}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                stroke="#f1f5f9"
                strokeWidth="1"
              />
              <text
                x={width - padRight + 6}
                y={y + 4}
                fontSize="10"
                fill="#64748b"
                className="font-mono tabular-nums"
              >
                {symbol}{labelPrice.toFixed(2)}
              </text>
            </g>
          );
        })}

        {/* Target 2R line */}
        <line
          x1={padLeft}
          y1={toY(targetPrice)}
          x2={width - padRight}
          y2={toY(targetPrice)}
          stroke="#16a34a"
          strokeWidth="1"
          strokeDasharray="4 4"
        />

        {/* VWAP line */}
        <line
          x1={padLeft}
          y1={toY(vwap)}
          x2={width - padRight}
          y2={toY(vwap)}
          stroke="#0284c7"
          strokeWidth="1.25"
          strokeDasharray="3 3"
        />

        {/* Stop Loss line */}
        <line
          x1={padLeft}
          y1={toY(stopLoss)}
          x2={width - padRight}
          y2={toY(stopLoss)}
          stroke="#dc2626"
          strokeWidth="1"
          strokeDasharray="4 4"
        />

        {/* Area & Price Line */}
        <path d={areaPath} fill="#0f172a" fillOpacity="0.04" />
        <path d={linePath} fill="none" stroke="#0f172a" strokeWidth="2" strokeLinejoin="round" />

        {/* Candlesticks subtle wicks + interactive columns */}
        {candles.map((c, idx) => {
          const x = toX(idx);
          const colW = chartW / Math.max(1, candles.length);
          const isUp = c.close >= c.open;
          return (
            <g key={c.time + idx}>
              <line
                x1={x}
                y1={toY(c.high)}
                x2={x}
                y2={toY(c.low)}
                stroke={isUp ? '#16a34a' : '#dc2626'}
                strokeWidth="1.2"
                strokeOpacity="0.45"
              />
              {hoverIdx === idx && (
                <circle
                  cx={x}
                  cy={toY(c.close)}
                  r="4"
                  fill="#0f172a"
                  stroke="#ffffff"
                  strokeWidth="1.5"
                />
              )}
              <rect
                x={x - colW / 2}
                y={padTop}
                width={colW}
                height={chartH}
                fill="transparent"
                onMouseEnter={() => setHoverIdx(idx)}
              />
            </g>
          );
        })}

        {/* X-axis timestamps */}
        {candles.map((c, idx) => {
          const step = Math.max(4, Math.floor(candles.length / 5));
          const isLast = idx === candles.length - 1;
          const tooCloseToLast = candles.length - 1 - idx < 3 && !isLast;
          if ((idx % step !== 0 || tooCloseToLast) && !isLast) return null;
          return (
            <text
              key={`${c.time}-${idx}`}
              x={toX(idx)}
              y={height - 6}
              textAnchor={isLast ? 'end' : idx === 0 ? 'start' : 'middle'}
              fontSize="10"
              fill="#64748b"
              className="font-mono"
            >
              {c.time}
            </text>
          );
        })}
      </svg>
    </div>
  );
}
