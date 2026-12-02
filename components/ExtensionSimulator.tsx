'use client';

import React, { useMemo, useState } from 'react';
import { Download, Globe, PanelRight, Puzzle } from 'lucide-react';
import { calculateBudgetAndSizing } from '@/lib/trading/engine';
import type {
  ExtensionConfig,
  MarketQuote,
  MultiTimeframeBundle,
  TimeframeId,
  TradingDecision,
  TradingOpportunity,
} from '@/lib/trading/types';

interface ExtensionSimulatorProps {
  activeQuote: MarketQuote;
  activeTimeframe: TimeframeId;
  mtfBundle: MultiTimeframeBundle;
  decision: TradingDecision;
  opportunities: TradingOpportunity[];
  config: ExtensionConfig;
  onUpdateConfig: (next: ExtensionConfig) => void;
  onSelectSymbol: (symbol: string) => void;
  onDownloadZip: () => void;
  isDownloading: boolean;
}

const SIMULATED_TABS = [
  { label: 'TradingView — NVDA', url: 'tradingview.com/chart/?symbol=NASDAQ:NVDA', symbol: 'NVDA', platform: 'TradingView' },
  { label: 'Zerodha Kite — RELIANCE', url: 'kite.zerodha.com/chart/NSE/RELIANCE', symbol: 'RELIANCE.NS', platform: 'Zerodha Kite' },
  { label: 'Groww — TATACONSUM', url: 'groww.in/stocks/tata-consumer-products', symbol: 'TATACONSUM.NS', platform: 'Groww' },
  { label: 'Yahoo Finance — TSLA', url: 'finance.yahoo.com/quote/TSLA', symbol: 'TSLA', platform: 'Yahoo Finance' },
];

const PREVIEW_TFS: TimeframeId[] = ['1m', '5m', '15m', '1h', '1d'];

export default function ExtensionSimulator({
  activeQuote,
  activeTimeframe,
  mtfBundle,
  decision,
  opportunities,
  config,
  onUpdateConfig,
  onSelectSymbol,
  onDownloadZip,
  isDownloading,
}: ExtensionSimulatorProps) {
  const [surfaceMode, setSurfaceMode] = useState<'popup' | 'sidepanel'>('popup');
  const [extTab, setExtTab] = useState<'decision' | 'mtf' | 'feed' | 'ticket'>('decision');
  const [extConfirmed, setExtConfirmed] = useState(false);
  const [extOrderNote, setExtOrderNote] = useState<string | null>(null);

  const matchedTabIdx = SIMULATED_TABS.findIndex((t) => t.symbol === activeQuote.symbol);
  const effectiveSelectValue = matchedTabIdx >= 0 ? String(matchedTabIdx) : 'custom';

  const curSym = activeQuote.currency === 'INR' ? '₹' : '$';
  const budget = useMemo(
    () =>
      calculateBudgetAndSizing({
        accountBalance: config.accountBalance,
        riskPct: config.riskPerTradePct,
        cashBufferPct: config.cashBufferPct,
        entryPrice: activeQuote.price,
        stopLoss: decision.stopLoss,
      }),
    [config, activeQuote.price, decision.stopLoss]
  );

  const isBuy = decision.signal.includes('BUY');
  const isSell = decision.signal.includes('SELL');

  return (
    <aside
      id="extension-preview"
      className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-4"
    >
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-display font-bold text-slate-900">
            1-Click Browser Extension v2.0
          </h2>
          <p className="text-xs text-slate-500">
            Live Screen Intelligence · MTF &amp; Opportunity Alerts
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setSurfaceMode('popup')}
            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              surfaceMode === 'popup'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Popup
          </button>
          <button
            type="button"
            onClick={() => setSurfaceMode('sidepanel')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              surfaceMode === 'sidepanel'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <PanelRight className="w-3.5 h-3.5" />
            <span>Side Panel</span>
          </button>
        </div>
      </div>

      {/* Simulated Chrome Toolbar & Broker Tab Selector */}
      <div className="border border-slate-200 rounded-lg overflow-hidden bg-slate-100">
        <div className="flex items-center justify-between gap-2 px-3 py-2 bg-slate-200/80 border-b border-slate-300 text-xs">
          <div className="flex items-center gap-1.5 min-w-0">
            <Globe className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <select
              value={effectiveSelectValue}
              aria-label="Simulated active browser trading tab"
              onChange={(e) => {
                if (e.target.value === 'custom') return;
                const idx = Number(e.target.value);
                if (config.autoDetectTicker && SIMULATED_TABS[idx]) {
                  onSelectSymbol(SIMULATED_TABS[idx].symbol);
                }
              }}
              className="bg-white border border-slate-300 rounded px-2 py-1 text-xs text-slate-800 truncate w-full min-w-0 max-w-[210px] sm:max-w-[230px]"
            >
              {SIMULATED_TABS.map((t, i) => (
                <option key={t.url} value={String(i)}>
                  {t.url}
                </option>
              ))}
              {matchedTabIdx < 0 && (
                <option value="custom">
                  tradingview.com/chart/?symbol={activeQuote.symbol}
                </option>
              )}
            </select>
          </div>

          <button
            type="button"
            onClick={() => onSelectSymbol(activeQuote.symbol)}
            title="Simulate 1-click extension icon press"
            aria-label="Simulate 1-click extension icon press"
            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-900 text-white text-[11px] font-medium shrink-0 cursor-pointer hover:bg-slate-800"
          >
            <Puzzle className="w-3 h-3" />
            <span>1-Click</span>
          </button>
        </div>

        {/* Simulated v2.0 Extension Body */}
        <div className="p-3 bg-slate-50">
          <div
            className={`mx-auto bg-white border border-slate-200 rounded-lg p-3.5 flex flex-col gap-3 ${
              surfaceMode === 'popup' ? 'max-w-[360px]' : 'w-full'
            }`}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <div>
                <div className="text-sm font-bold text-slate-900">
                  {activeQuote.symbol} · {activeTimeframe}
                </div>
                <div className="text-[11px] text-slate-500">
                  {matchedTabIdx >= 0 ? SIMULATED_TABS[matchedTabIdx].platform : 'TradingView'} · {mtfBundle.freshness.source === 'live' ? 'Live' : 'Snapshot'}
                </div>
              </div>
              <div className="text-right tabular-nums">
                <div className="text-sm font-mono font-bold text-slate-900">
                  {curSym}{activeQuote.price.toFixed(2)}
                </div>
                <div
                  className={`text-[11px] font-mono font-semibold ${
                    activeQuote.changePct >= 0 ? 'text-emerald-700' : 'text-red-600'
                  }`}
                >
                  {activeQuote.changePct >= 0 ? '+' : ''}
                  {activeQuote.changePct.toFixed(2)}%
                </div>
              </div>
            </div>

            {/* Extension Tabs */}
            <div className="grid grid-cols-4 gap-1 bg-slate-100 p-1 rounded-md">
              {[
                { id: 'decision', label: 'Decision' },
                { id: 'mtf', label: 'MTF' },
                { id: 'feed', label: 'Alerts' },
                { id: 'ticket', label: 'Order' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setExtTab(t.id as typeof extTab)}
                  className={`py-1 text-[11px] font-semibold rounded transition-colors cursor-pointer ${
                    extTab === t.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {extTab === 'decision' && (
              <div className="flex flex-col gap-2 text-xs">
                <div
                  className={`rounded-md px-3 py-2 flex items-center justify-between text-white ${
                    isBuy ? 'bg-emerald-700' : isSell ? 'bg-red-700' : 'bg-slate-900'
                  }`}
                >
                  <span className="font-bold">{decision.signal}</span>
                  <span className="font-mono tabular-nums">{decision.confidenceScore}% agree</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Entry Zone</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">
                    {curSym}{decision.entryZoneLow.toFixed(2)}–{curSym}{decision.entryZoneHigh.toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Stop Loss (ATR)</span>
                  <span className="font-mono tabular-nums text-red-600 font-semibold">
                    {curSym}{decision.stopLoss.toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Targets T1 / T2</span>
                  <span className="font-mono tabular-nums text-emerald-700 font-semibold">
                    {curSym}{decision.target1.toFixed(2)} / {curSym}{decision.target2.toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Risk : Reward</span>
                  <span className="font-mono tabular-nums text-slate-900">
                    1:{decision.riskRewardRatio.toFixed(2)}
                  </span>
                </div>
              </div>
            )}

            {extTab === 'mtf' && (
              <div className="text-xs border border-slate-200 rounded overflow-hidden">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 text-[11px] text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="py-1.5 px-2">TF</th>
                      <th className="py-1.5 px-2">Trend</th>
                      <th className="py-1.5 px-2">Signal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {PREVIEW_TFS.map((tf) => {
                      const row = mtfBundle.timeframes[tf];
                      return (
                        <tr key={tf}>
                          <td className="py-1.5 px-2 font-mono font-bold text-slate-900">{tf}</td>
                          <td
                            className={`py-1.5 px-2 ${
                              !row.available
                                ? 'text-slate-400'
                                : row.trend === 'Bullish'
                                  ? 'text-emerald-700'
                                  : row.trend === 'Bearish'
                                    ? 'text-red-600'
                                    : 'text-slate-600'
                            }`}
                          >
                            {row.available ? row.trend : 'No Data'}
                          </td>
                          <td className="py-1.5 px-2 font-mono font-semibold text-slate-900">
                            {row.available ? row.signal : 'HOLD'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {extTab === 'feed' && (
              <div className="flex flex-col gap-2 text-xs">
                {opportunities.length === 0 ? (
                  <div className="text-slate-500 py-3 text-center">
                    Monitoring chart — live BUY/SELL triggers appear here automatically.
                  </div>
                ) : (
                  opportunities.slice(0, 3).map((opp) => (
                    <div key={opp.id} className="border border-slate-200 rounded p-2">
                      <div className="flex justify-between font-semibold text-slate-900">
                        <span>{opp.signal} · {opp.symbol}</span>
                        <span className="font-mono text-[11px] text-slate-500">{opp.timeframe}</span>
                      </div>
                      <div className="text-[11px] text-slate-600 mt-0.5 truncate">
                        {opp.reasons[0] || opp.eventType}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {extTab === 'ticket' && (
              <div className="flex flex-col gap-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Paper Ticket</span>
                  <span className="font-mono font-bold text-slate-900">
                    {isSell ? 'SELL' : 'BUY'} {budget.recommendedShares} {activeQuote.symbol}
                  </span>
                </div>
                <label className="flex items-start gap-2 text-[11px] text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={extConfirmed}
                    onChange={(e) => setExtConfirmed(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>I explicitly confirm this paper order before execution.</span>
                </label>
                <button
                  type="button"
                  disabled={!extConfirmed || budget.recommendedShares <= 0}
                  onClick={() => {
                    setExtOrderNote(`Confirmed paper order for ${budget.recommendedShares} ${activeQuote.symbol}`);
                    setExtConfirmed(false);
                  }}
                  className="w-full py-1.5 bg-slate-900 text-white rounded text-xs font-semibold disabled:opacity-45 cursor-pointer"
                >
                  Confirm Paper Order
                </button>
                {extOrderNote && (
                  <div className="text-[11px] text-emerald-700 font-medium">{extOrderNote}</div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Extension Packaging Defaults */}
      <div className="border-t border-slate-200 pt-3 flex flex-col gap-3">
        <div className="text-xs font-semibold text-slate-700">
          Bake Default Settings Into Your Extension
        </div>
        <div className="grid grid-cols-2 gap-2.5 text-xs">
          <label className="flex flex-col gap-1 text-slate-600">
            Default Market
            <select
              value={config.defaultMarket}
              onChange={(e) =>
                onUpdateConfig({
                  ...config,
                  defaultMarket: e.target.value === 'NSE' ? 'NSE' : 'US',
                })
              }
              className="px-2.5 py-1.5 border border-slate-300 rounded-md bg-white text-slate-900"
            >
              <option value="US">US (NYSE / NASDAQ)</option>
              <option value="NSE">India (NSE .NS)</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-slate-600">
            Account Capital
            <input
              type="number"
              min={100}
              value={config.accountBalance}
              onChange={(e) =>
                onUpdateConfig({
                  ...config,
                  accountBalance: Math.max(100, Number(e.target.value)),
                })
              }
              className="px-2.5 py-1.5 border border-slate-300 rounded-md font-mono tabular-nums text-slate-900"
            />
          </label>
        </div>

        <div className="flex flex-col gap-1.5 text-xs text-slate-700">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={config.autoDetectTicker}
              onChange={(e) =>
                onUpdateConfig({ ...config, autoDetectTicker: e.target.checked })
              }
            />
            <span>Auto-detect symbol &amp; timeframe on TradingView, Kite, Groww &amp; Yahoo</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={config.enableNotifications}
              onChange={(e) =>
                onUpdateConfig({ ...config, enableNotifications: e.target.checked })
              }
            />
            <span>Enable real-time desktop opportunity notifications</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={config.enableSidePanel}
              onChange={(e) =>
                onUpdateConfig({ ...config, enableSidePanel: e.target.checked })
              }
            />
            <span>Include Chrome Side Panel permission for persistent chart docking</span>
          </label>
        </div>

        <button
          type="button"
          onClick={onDownloadZip}
          disabled={isDownloading}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-slate-900 text-white text-sm font-semibold rounded-lg hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-60"
        >
          <Download className="w-4 h-4" />
          <span>{isDownloading ? 'Packaging Extension...' : 'Download Chrome Extension (.zip)'}</span>
        </button>
      </div>
    </aside>
  );
}
