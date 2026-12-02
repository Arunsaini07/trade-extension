'use client';

import React, { useMemo, useState } from 'react';
import { Download, Globe, PanelRight, Puzzle } from 'lucide-react';
import {
  buildEntryPlan,
  buildExitPlan,
  calculateBudgetAndSizing,
  runTimeMachineSimulation,
} from '@/lib/trading/engine';
import type { ExtensionConfig, MarketQuote } from '@/lib/trading/types';

interface ExtensionSimulatorProps {
  activeQuote: MarketQuote;
  config: ExtensionConfig;
  onUpdateConfig: (next: ExtensionConfig) => void;
  onSelectSymbol: (symbol: string) => void;
  onDownloadZip: () => void;
  isDownloading: boolean;
}

const SIMULATED_TABS = [
  { label: 'TradingView — NVDA', url: 'tradingview.com/chart/?symbol=NASDAQ:NVDA', symbol: 'NVDA' },
  { label: 'Zerodha Kite — RELIANCE', url: 'kite.zerodha.com/chart/NSE/RELIANCE', symbol: 'RELIANCE.NS' },
  { label: 'Yahoo Finance — TSLA', url: 'finance.yahoo.com/quote/TSLA', symbol: 'TSLA' },
  { label: 'Robinhood — AAPL', url: 'robinhood.com/stocks/AAPL', symbol: 'AAPL' },
];

export default function ExtensionSimulator({
  activeQuote,
  config,
  onUpdateConfig,
  onSelectSymbol,
  onDownloadZip,
  isDownloading,
}: ExtensionSimulatorProps) {
  const [surfaceMode, setSurfaceMode] = useState<'popup' | 'sidepanel'>('popup');
  const [extTab, setExtTab] = useState<'entry' | 'risk' | 'sim' | 'ticket'>('entry');
  const [extConfirmed, setExtConfirmed] = useState(false);
  const [extOrderNote, setExtOrderNote] = useState<string | null>(null);

  const matchedTabIdx = SIMULATED_TABS.findIndex((t) => t.symbol === activeQuote.symbol);
  const effectiveSelectValue = matchedTabIdx >= 0 ? String(matchedTabIdx) : 'custom';

  const curSym = activeQuote.currency === 'INR' ? '₹' : '$';
  const entryPlan = useMemo(() => buildEntryPlan(activeQuote), [activeQuote]);
  const exitPlan = useMemo(
    () => buildExitPlan(activeQuote.price, activeQuote.atr14, 'BUY', activeQuote.symbol),
    [activeQuote]
  );
  const budget = useMemo(
    () =>
      calculateBudgetAndSizing({
        accountBalance: config.accountBalance,
        riskPct: config.riskPerTradePct,
        cashBufferPct: config.cashBufferPct,
        entryPrice: activeQuote.price,
        stopLoss: exitPlan.stopLoss,
      }),
    [config, activeQuote.price, exitPlan.stopLoss]
  );
  const sim = useMemo(
    () =>
      runTimeMachineSimulation(
        {
          startingCapital: config.accountBalance,
          winRatePct: 54,
          rewardToRisk: 2.0,
          riskPerTradePct: config.riskPerTradePct,
          tradesCount: 40,
          simulations: 500,
        },
        98765
      ),
    [config.accountBalance, config.riskPerTradePct]
  );

  return (
    <aside
      id="extension-preview"
      className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-4"
    >
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-display font-bold text-slate-900">
            1-Click Browser Extension
          </h2>
          <p className="text-xs text-slate-500">
            Chrome Manifest V3 · Auto-detects ticker on trading tabs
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
              className="bg-white border border-slate-300 rounded px-2 py-1 text-xs text-slate-800 truncate max-w-[230px]"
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

        {/* Simulated Extension Body */}
        <div className="p-3 bg-slate-50">
          <div
            className={`mx-auto bg-white border border-slate-200 rounded-lg p-3.5 flex flex-col gap-3 ${
              surfaceMode === 'popup' ? 'max-w-[360px]' : 'w-full'
            }`}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <div>
                <div className="text-sm font-bold text-slate-900">{activeQuote.symbol}</div>
                <div className="text-[11px] text-slate-500">
                  {config.autoDetectTicker ? 'Auto-detected from active tab' : 'Manual ticker mode'}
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
                { id: 'entry', label: 'Setup' },
                { id: 'risk', label: 'Sizing' },
                { id: 'sim', label: 'Sim' },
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

            {extTab === 'entry' && (
              <div className="flex flex-col gap-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Bias / Readiness</span>
                  <span className="font-mono font-semibold text-slate-900">
                    {entryPlan.bias} · {entryPlan.readinessScore}%
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">VWAP / RSI(14)</span>
                  <span className="font-mono tabular-nums text-slate-900">
                    {curSym}{activeQuote.vwap.toFixed(2)} · {activeQuote.rsi14.toFixed(1)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Hard Stop (1.25 ATR)</span>
                  <span className="font-mono tabular-nums text-red-600 font-semibold">
                    {curSym}{exitPlan.stopLoss.toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Target 2R</span>
                  <span className="font-mono tabular-nums text-emerald-700 font-semibold">
                    {curSym}{exitPlan.target2.toFixed(2)}
                  </span>
                </div>
              </div>
            )}

            {extTab === 'risk' && (
              <div className="flex flex-col gap-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Position Size</span>
                  <span className="font-mono font-bold text-slate-900 tabular-nums">
                    {budget.recommendedShares} shares
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Notional Value</span>
                  <span className="font-mono tabular-nums text-slate-900">
                    {curSym}{budget.positionValue.toLocaleString()}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Dollar Risk</span>
                  <span className="font-mono tabular-nums text-slate-900">
                    {curSym}{budget.actualRiskDollars.toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Cash Buffer Kept</span>
                  <span className="font-mono tabular-nums text-emerald-700">
                    {config.cashBufferPct}%
                  </span>
                </div>
              </div>
            )}

            {extTab === 'sim' && (
              <div className="flex flex-col gap-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Expectancy (54% WR, 2R)</span>
                  <span className="font-mono font-bold text-emerald-700 tabular-nums">
                    +{sim.expectancyR.toFixed(2)}R / trade
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Median Ending Equity</span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {curSym}{sim.medianEndingCapital.toLocaleString()}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Median Max Drawdown</span>
                  <span className="font-mono tabular-nums text-slate-900">
                    -{sim.medianMaxDrawdownPct}%
                  </span>
                </div>
              </div>
            )}

            {extTab === 'ticket' && (
              <div className="flex flex-col gap-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Paper Ticket</span>
                  <span className="font-mono font-bold text-slate-900">
                    BUY {budget.recommendedShares} {activeQuote.symbol}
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
          Bake Default Settings Into Your Downloaded Extension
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
            <span>Auto-detect active ticker on TradingView, Zerodha Kite, Groww & Yahoo</span>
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
