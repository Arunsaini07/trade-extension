'use client';

import React from 'react';
import { BellRing, CheckCircle2, ShieldAlert, TrendingDown, TrendingUp } from 'lucide-react';
import type {
  BacktestMetrics,
  ExtensionConfig,
  MarketIndexSummary,
  MultiTimeframeBundle,
  StrategySignalItem,
  TimeframeId,
  TradingDecision,
  TradingOpportunity,
  TradingStyle,
} from '@/lib/trading/types';

interface TradingIntelligencePanelsProps {
  mode: 'decision' | 'mtf' | 'strategies' | 'opportunities';
  decision: TradingDecision;
  bundle: MultiTimeframeBundle;
  backtest: BacktestMetrics | null;
  indices: MarketIndexSummary[];
  allStrategies: StrategySignalItem[];
  enabledStrategies: Record<string, boolean>;
  onToggleStrategy: (id: string) => void;
  config: ExtensionConfig;
  onUpdateConfig: (next: ExtensionConfig) => void;
  opportunities: TradingOpportunity[];
  autoMonitor: boolean;
  onToggleAutoMonitor: () => void;
  onClearOpportunities: () => void;
  onSelectTimeframe: (tf: TimeframeId) => void;
}

const ORDERED_TFS: TimeframeId[] = [
  '1m',
  '3m',
  '5m',
  '10m',
  '15m',
  '30m',
  '1h',
  '4h',
  '1d',
  '1wk',
];

export default function TradingIntelligencePanels({
  mode,
  decision,
  bundle,
  backtest,
  indices,
  allStrategies,
  enabledStrategies,
  onToggleStrategy,
  config,
  onUpdateConfig,
  opportunities,
  autoMonitor,
  onToggleAutoMonitor,
  onClearOpportunities,
  onSelectTimeframe,
}: TradingIntelligencePanelsProps) {
  const cur = decision.currency === 'INR' ? '₹' : '$';

  if (mode === 'decision') {
    const isBuy = decision.signal.includes('BUY');
    const isSell = decision.signal.includes('SELL');

    return (
      <div className="flex flex-col gap-4">
        {/* Market Context Indices Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {indices.map((idx) => (
            <div
              key={idx.symbol}
              className="border border-slate-200 rounded-lg px-3 py-2 bg-slate-50 flex items-center justify-between"
            >
              <div>
                <div className="text-[11px] font-semibold text-slate-600">{idx.name}</div>
                <div className="text-xs font-mono font-bold text-slate-900 tabular-nums">
                  {idx.price.toLocaleString()}
                </div>
              </div>
              <div
                className={`text-xs font-mono font-semibold tabular-nums ${
                  idx.changePct >= 0 ? 'text-emerald-700' : 'text-red-600'
                }`}
              >
                {idx.changePct >= 0 ? '+' : ''}
                {idx.changePct.toFixed(2)}%
              </div>
            </div>
          ))}
        </div>

        {/* Decision Header + Style Selector */}
        <div className="border border-slate-200 rounded-lg p-4 flex flex-col gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-3">
              <div
                className={`px-3.5 py-2 rounded-lg font-display font-bold text-lg flex items-center gap-2 ${
                  isBuy
                    ? 'bg-emerald-700 text-white'
                    : isSell
                      ? 'bg-red-700 text-white'
                      : 'bg-slate-900 text-white'
                }`}
              >
                {isBuy ? (
                  <TrendingUp className="w-5 h-5" />
                ) : isSell ? (
                  <TrendingDown className="w-5 h-5" />
                ) : (
                  <ShieldAlert className="w-5 h-5" />
                )}
                <span>{decision.signal}</span>
              </div>
              <div>
                <div className="text-sm font-semibold text-slate-900">
                  {decision.stockName} ({decision.symbol})
                </div>
                <div className="text-xs text-slate-500 tabular-nums">
                  Agreement {decision.confidenceScore}% ({decision.strategyAgreementPct}% strategies align) · {decision.trendStrengthLabel}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start sm:self-auto">
              {(['Scalping', 'Intraday', 'Momentum', 'Swing'] as TradingStyle[]).map((style) => (
                <button
                  key={style}
                  type="button"
                  onClick={() => onUpdateConfig({ ...config, tradingStyle: style })}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    config.tradingStyle === style
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {style}
                </button>
              ))}
            </div>
          </div>

          {decision.blockedByRiskOrFreshness && (
            <div className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
              {decision.blockedByRiskOrFreshness}
            </div>
          )}

          {/* 16-Field Setup Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
            <div className="border border-slate-200 rounded-lg p-2.5">
              <div className="text-slate-500">Entry Zone</div>
              <div className="font-mono font-bold text-slate-900 tabular-nums mt-0.5">
                {cur}{decision.entryZoneLow.toFixed(2)}–{cur}{decision.entryZoneHigh.toFixed(2)}
              </div>
            </div>
            <div className="border border-slate-200 rounded-lg p-2.5">
              <div className="text-slate-500">Stop Loss (ATR)</div>
              <div className="font-mono font-bold text-red-600 tabular-nums mt-0.5">
                {cur}{decision.stopLoss.toFixed(2)}
              </div>
            </div>
            <div className="border border-slate-200 rounded-lg p-2.5">
              <div className="text-slate-500">Target 1 (1.5R)</div>
              <div className="font-mono font-bold text-emerald-700 tabular-nums mt-0.5">
                {cur}{decision.target1.toFixed(2)}
              </div>
            </div>
            <div className="border border-slate-200 rounded-lg p-2.5">
              <div className="text-slate-500">Target 2 / 3</div>
              <div className="font-mono font-bold text-emerald-700 tabular-nums mt-0.5">
                {cur}{decision.target2.toFixed(2)} / {cur}{decision.target3.toFixed(2)}
              </div>
            </div>
            <div className="border border-slate-200 rounded-lg p-2.5">
              <div className="text-slate-500">Risk : Reward</div>
              <div className="font-mono font-bold text-slate-900 tabular-nums mt-0.5">
                1 : {decision.riskRewardRatio.toFixed(2)}
              </div>
            </div>
            <div className="border border-slate-200 rounded-lg p-2.5">
              <div className="text-slate-500">Invalidation</div>
              <div className="font-mono font-bold text-slate-900 tabular-nums mt-0.5">
                {cur}{decision.invalidationLevel.toFixed(2)}
              </div>
            </div>
          </div>

          {/* Supporting & Opposing + Pillar Breakdown */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
            <div className="border border-slate-200 rounded-lg p-3.5 flex flex-col gap-2">
              <div className="font-semibold text-slate-900">
                Decision Rationale ({decision.supportingStrategies.length} supporting · {decision.opposingSignals.length} opposing)
              </div>
              <ul className="flex flex-col gap-1.5 text-slate-700">
                {decision.reasons.map((r, i) => (
                  <li key={i} className="leading-relaxed">
                    • {r}
                  </li>
                ))}
              </ul>
              {decision.opposingSignals.length > 0 && (
                <div className="pt-2 border-t border-slate-100 text-amber-800">
                  <div className="font-semibold mb-1">Opposing Signals</div>
                  {decision.opposingSignals.map((o) => (
                    <div key={o.id}>• {o.name}: {o.detail}</div>
                  ))}
                </div>
              )}
            </div>

            <div className="border border-slate-200 rounded-lg p-3.5 flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-900">5-Pillar Scoring Architecture</span>
                <span className="text-[11px] text-slate-500">
                  Evaluated {decision.analyzedTimeframes.length} timeframes
                </span>
              </div>
              <div className="flex flex-col gap-2">
                {decision.pillars.map((p) => (
                  <div key={p.pillar} className="flex flex-col gap-0.5">
                    <div className="flex justify-between">
                      <span className="text-slate-700 font-medium">
                        {p.pillar} ({p.weightPct}%)
                      </span>
                      <span
                        className={`font-mono font-semibold tabular-nums ${
                          p.weightedContribution > 0
                            ? 'text-emerald-700'
                            : p.weightedContribution < 0
                              ? 'text-red-600'
                              : 'text-slate-600'
                        }`}
                      >
                        {p.weightedContribution >= 0 ? '+' : ''}
                        {p.weightedContribution.toFixed(1)} pts
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500">{p.summary}</div>
                  </div>
                ))}
              </div>
              <div className="text-[11px] text-slate-500 pt-1 border-t border-slate-100">
                Transparent quantitative score; strategy agreement does not guarantee future profit.
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (mode === 'mtf') {
    return (
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-slate-600">
            Data Freshness: <strong className="text-slate-900">{bundle.freshness.note}</strong>
          </span>
          <span className="text-slate-500">
            Click any timeframe row to inspect its chart &amp; indicators
          </span>
        </div>

        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-2.5 px-3 font-semibold">Timeframe</th>
                <th className="py-2.5 px-3 font-semibold">Trend</th>
                <th className="py-2.5 px-3 font-semibold">Signal</th>
                <th className="py-2.5 px-3 font-semibold text-right">RSI(14)</th>
                <th className="py-2.5 px-3 font-semibold text-right">ADX(14)</th>
                <th className="py-2.5 px-3 font-semibold text-right">Bars</th>
                <th className="py-2.5 px-3 font-semibold">Confirmation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {ORDERED_TFS.map((tf) => {
                const row = bundle.timeframes[tf];
                const isSelected = bundle.activeTimeframe === tf;
                return (
                  <tr
                    key={tf}
                    onClick={() => onSelectTimeframe(tf)}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'bg-sky-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="py-2 px-3 font-mono font-bold text-slate-900">
                      {tf} {isSelected && '· Active'}
                    </td>
                    <td
                      className={`py-2 px-3 font-medium ${
                        !row.available
                          ? 'text-slate-400'
                          : row.trend === 'Bullish'
                            ? 'text-emerald-700'
                            : row.trend === 'Bearish'
                              ? 'text-red-600'
                              : 'text-slate-600'
                      }`}
                    >
                      {row.available ? row.trend : 'Unavailable'}
                    </td>
                    <td
                      className={`py-2 px-3 font-mono font-bold ${
                        !row.available
                          ? 'text-slate-400'
                          : row.signal === 'BUY'
                            ? 'text-emerald-700'
                            : row.signal === 'SELL'
                              ? 'text-red-600'
                              : 'text-slate-600'
                      }`}
                    >
                      {row.available ? row.signal : 'HOLD'}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700">
                      {row.available ? row.rsi14.toFixed(1) : '--'}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700">
                      {row.available ? row.adx14.toFixed(1) : '--'}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-500">
                      {row.barCount} ({row.source})
                    </td>
                    <td className="py-2 px-3 text-slate-600">{row.confirmation}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (mode === 'strategies') {
    return (
      <div className="flex flex-col gap-4">
        {/* Backtest Validation Summary */}
        {backtest && (
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 text-xs">
            <div className="border border-slate-200 rounded-lg p-3">
              <div className="text-slate-500">Walk-Forward Bars</div>
              <div className="font-mono font-bold text-slate-900 mt-0.5 tabular-nums">
                {backtest.barsTested} ({backtest.timeframe})
              </div>
            </div>
            <div className="border border-slate-200 rounded-lg p-3">
              <div className="text-slate-500">Total Signals</div>
              <div className="font-mono font-bold text-slate-900 mt-0.5 tabular-nums">
                {backtest.totalSignals} ({backtest.buySignals}B / {backtest.sellSignals}S)
              </div>
            </div>
            <div className="border border-slate-200 rounded-lg p-3">
              <div className="text-slate-500">Historical Win Rate</div>
              <div className="font-mono font-bold text-slate-900 mt-0.5 tabular-nums">
                {backtest.winRatePct}%
              </div>
            </div>
            <div className="border border-slate-200 rounded-lg p-3">
              <div className="text-slate-500">False Positives</div>
              <div className="font-mono font-bold text-amber-700 mt-0.5 tabular-nums">
                {backtest.falsePositivePct}%
              </div>
            </div>
            <div className="border border-slate-200 rounded-lg p-3">
              <div className="text-slate-500">Avg Return / Signal</div>
              <div
                className={`font-mono font-bold mt-0.5 tabular-nums ${
                  backtest.avgReturnR >= 0 ? 'text-emerald-700' : 'text-red-600'
                }`}
              >
                {backtest.avgReturnR >= 0 ? '+' : ''}
                {backtest.avgReturnR}R
              </div>
            </div>
            <div className="border border-slate-200 rounded-lg p-3">
              <div className="text-slate-500">Profit Factor</div>
              <div className="font-mono font-bold text-slate-900 mt-0.5 tabular-nums">
                {backtest.profitFactor}
              </div>
            </div>
          </div>
        )}

        {/* Weight Configuration */}
        <div className="border border-slate-200 rounded-lg p-3.5">
          <div className="text-xs font-semibold text-slate-900 mb-2">
            Configurable Decision Pillar Weights
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
            {(
              [
                ['trend', 'Trend %'],
                ['priceAction', 'Price Action %'],
                ['momentum', 'Momentum %'],
                ['volume', 'Volume %'],
                ['multiTimeframe', 'MTF %'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="flex flex-col gap-1 text-slate-600">
                {label}
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={config.weights[key]}
                  onChange={(e) =>
                    onUpdateConfig({
                      ...config,
                      weights: {
                        ...config.weights,
                        [key]: Math.max(0, Math.min(100, Number(e.target.value))),
                      },
                    })
                  }
                  className="px-2.5 py-1.5 border border-slate-300 rounded-md font-mono tabular-nums text-slate-900"
                />
              </label>
            ))}
          </div>
        </div>

        {/* Modular Strategy Checklist */}
        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-2 px-3 font-semibold">Enabled</th>
                <th className="py-2 px-3 font-semibold">Strategy Module</th>
                <th className="py-2 px-3 font-semibold">Category</th>
                <th className="py-2 px-3 font-semibold">Bias</th>
                <th className="py-2 px-3 font-semibold">Readout</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {allStrategies.map((st) => {
                const isOn = enabledStrategies[st.id] !== false;
                return (
                  <tr key={st.id} className="hover:bg-slate-50">
                    <td className="py-2 px-3">
                      <input
                        type="checkbox"
                        checked={isOn}
                        aria-label={`Toggle ${st.name}`}
                        onChange={() => onToggleStrategy(st.id)}
                      />
                    </td>
                    <td className="py-2 px-3 font-medium text-slate-900">{st.name}</td>
                    <td className="py-2 px-3 text-slate-500">{st.category}</td>
                    <td
                      className={`py-2 px-3 font-mono font-bold ${
                        st.direction === 'BULLISH'
                          ? 'text-emerald-700'
                          : st.direction === 'BEARISH'
                            ? 'text-red-600'
                            : 'text-slate-500'
                      }`}
                    >
                      {st.direction}
                    </td>
                    <td className="py-2 px-3 font-mono text-slate-700">{st.detail}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onToggleAutoMonitor}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              autoMonitor
                ? 'bg-emerald-700 text-white'
                : 'bg-slate-200 text-slate-800'
            }`}
          >
            <BellRing className="w-3.5 h-3.5" />
            <span>{autoMonitor ? 'Auto-Monitor ON' : 'Auto-Monitor Paused'}</span>
          </button>
          <span className="text-xs text-slate-500">
            Polls active chart every {config.analysisIntervalSec}s · Duplicate alerts suppressed
          </span>
        </div>

        <button
          type="button"
          onClick={onClearOpportunities}
          className="px-3 py-1.5 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          Clear Feed
        </button>
      </div>

      {opportunities.length === 0 ? (
        <div className="border border-slate-200 rounded-lg p-6 text-center text-xs text-slate-500">
          No actionable BUY/SELL opportunities triggered yet for the active chart. When all pillar &amp; risk checks pass, alerts appear here automatically.
        </div>
      ) : (
        <div className="flex flex-col gap-2.5 max-h-96 overflow-y-auto">
          {opportunities.map((opp) => (
            <div
              key={opp.id}
              className="border border-slate-200 rounded-lg p-3.5 flex flex-col gap-1.5 bg-white"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CheckCircle2
                    className={`w-4 h-4 ${
                      opp.signal.includes('BUY') ? 'text-emerald-700' : 'text-red-600'
                    }`}
                  />
                  <span className="text-sm font-bold text-slate-900">
                    {opp.signal} · {opp.symbol} ({opp.timeframe})
                  </span>
                </div>
                <span className="text-xs font-mono text-slate-500">
                  {opp.eventType} · {opp.status}
                </span>
              </div>

              <div className="flex flex-wrap gap-4 text-xs font-mono tabular-nums text-slate-800">
                <span>
                  Entry {opp.currency === 'INR' ? '₹' : '$'}
                  {opp.entryZoneLow.toFixed(2)}–{opp.entryZoneHigh.toFixed(2)}
                </span>
                <span className="text-red-600">
                  SL {opp.currency === 'INR' ? '₹' : '$'}
                  {opp.stopLoss.toFixed(2)}
                </span>
                <span className="text-emerald-700">
                  T1 {opp.currency === 'INR' ? '₹' : '$'}
                  {opp.target1.toFixed(2)} / T2 {opp.target2.toFixed(2)}
                </span>
                <span>R:R 1:{opp.riskRewardRatio.toFixed(2)}</span>
              </div>

              <div className="text-xs text-slate-600">
                {opp.reasons.slice(0, 3).join(' · ')}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
