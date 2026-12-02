'use client';

import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bell,
  BellRing,
  Calculator,
  Check,
  Clock,
  Crosshair,
  FileBarChart2,
  Landmark,
  Layers,
  Newspaper,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Target,
} from 'lucide-react';
import {
  assessRiskGuardrails,
  buildEntryPlan,
  buildExitPlan,
  calculateBudgetAndSizing,
  runTimeMachineSimulation,
  scanUniverse,
} from '@/lib/trading/engine';
import {
  SEED_CONGRESS_DISCLOSURES,
  SEED_EARNINGS_REPORTS,
  SEED_NEWS_CATALYSTS,
  SNAPSHOT_QUOTES,
} from '@/lib/trading/seed-data';
import { evaluateModularStrategies } from '@/lib/trading/strategies';
import type {
  BacktestMetrics,
  ExtensionConfig,
  MarketIndexSummary,
  MarketQuote,
  MultiTimeframeBundle,
  PaperOrder,
  PriceAlert,
  SetupTag,
  SkillId,
  TimeframeId,
  TradingDecision,
  TradingOpportunity,
} from '@/lib/trading/types';
import IntradayChart from './IntradayChart';
import TradingIntelligencePanels from './TradingIntelligencePanels';

interface SkillWorkbenchProps {
  activeQuote: MarketQuote;
  mtfBundle: MultiTimeframeBundle;
  decision: TradingDecision;
  backtest: BacktestMetrics | null;
  indices: MarketIndexSummary[];
  activeTimeframe: TimeframeId;
  onSelectTimeframe: (tf: TimeframeId) => void;
  enabledStrategies: Record<string, boolean>;
  onToggleStrategy: (id: string) => void;
  opportunities: TradingOpportunity[];
  autoMonitor: boolean;
  onToggleAutoMonitor: () => void;
  onClearOpportunities: () => void;
  isLoadingQuote: boolean;
  quoteError: string | null;
  onSelectSymbol: (symbol: string) => void;
  onRefreshQuote: () => void;
  config: ExtensionConfig;
  onUpdateConfig: (next: ExtensionConfig) => void;
  paperOrders: PaperOrder[];
  onPlacePaperOrder: (order: PaperOrder) => void;
  onClosePaperOrder: (orderId: string) => void;
  alerts: PriceAlert[];
  onAddAlert: (alert: PriceAlert) => void;
  onRemoveAlert: (alertId: string) => void;
}

const SKILLS: { id: SkillId; label: string; repoSlug: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'decision', label: 'AI Decision', repoSlug: 'decision-engine', icon: Sparkles },
  { id: 'mtf', label: 'Multi-Timeframe', repoSlug: 'mtf-10-charts', icon: Layers },
  { id: 'strategies', label: 'Strategy Matrix', repoSlug: 'strategy-backtest', icon: SlidersHorizontal },
  { id: 'opportunities', label: 'Opportunity Feed', repoSlug: 'live-alerts', icon: BellRing },
  { id: 'scanner', label: 'Chart Scanner', repoSlug: 'trader-scanner', icon: Activity },
  { id: 'entry', label: 'Entry Timer', repoSlug: 'trader-entry', icon: Crosshair },
  { id: 'exit', label: 'Exit Planner', repoSlug: 'trader-exit', icon: Target },
  { id: 'budget', label: 'Budget Manager', repoSlug: 'trader-budget', icon: Calculator },
  { id: 'risk', label: 'Risk Manager', repoSlug: 'trader-risk', icon: ShieldCheck },
  { id: 'timemachine', label: 'Time Machine', repoSlug: 'trader-timemachine', icon: Clock },
  { id: 'broker', label: 'Paper Broker', repoSlug: 'trader-broker', icon: Check },
  { id: 'news', label: 'News Monitor', repoSlug: 'trader-news', icon: Newspaper },
  { id: 'alerts', label: 'Price Alerts', repoSlug: 'trader-alerts', icon: Bell },
  { id: 'analyst', label: 'Earnings Analyst', repoSlug: 'trader-analyst', icon: FileBarChart2 },
  { id: 'congress', label: 'Congress Tracker', repoSlug: 'trader-congress', icon: Landmark },
];

const TIMEFRAMES: TimeframeId[] = ['1m', '3m', '5m', '10m', '15m', '30m', '1h', '4h', '1d', '1wk'];

export default function SkillWorkbench({
  activeQuote,
  mtfBundle,
  decision,
  backtest,
  indices,
  activeTimeframe,
  onSelectTimeframe,
  enabledStrategies,
  onToggleStrategy,
  opportunities,
  autoMonitor,
  onToggleAutoMonitor,
  onClearOpportunities,
  isLoadingQuote,
  quoteError,
  onSelectSymbol,
  onRefreshQuote,
  config,
  onUpdateConfig,
  paperOrders,
  onPlacePaperOrder,
  onClosePaperOrder,
  alerts,
  onAddAlert,
  onRemoveAlert,
}: SkillWorkbenchProps) {
  const [activeSkill, setActiveSkill] = useState<SkillId>('decision');
  const [symbolInput, setSymbolInput] = useState(activeQuote.symbol);
  const [scannerFilter, setScannerFilter] = useState<'ALL' | SetupTag>('ALL');
  const [tradeSide, setTradeSide] = useState<'BUY' | 'SELL'>('BUY');
  const [realizedDailyPnl, setRealizedDailyPnl] = useState<number>(0);

  const [winRatePct, setWinRatePct] = useState(54);
  const [rewardToRisk, setRewardToRisk] = useState(2.0);
  const [tradesCount, setTradesCount] = useState(40);
  const [simSeed, setSimSeed] = useState(20261202);
  const [humanConfirmed, setHumanConfirmed] = useState(false);
  const [alertCondition, setAlertCondition] = useState<PriceAlert['condition']>('ABOVE');
  const [alertThreshold, setAlertThreshold] = useState('');
  const [congressFilter, setCongressFilter] = useState<'ACTIVE' | 'ALL'>('ALL');

  const curSym = activeQuote.currency === 'INR' ? '₹' : '$';
  const entryPlan = useMemo(() => buildEntryPlan(activeQuote), [activeQuote]);
  const exitPlan = useMemo(
    () => buildExitPlan(activeQuote.price, activeQuote.atr14, tradeSide, activeQuote.symbol),
    [activeQuote, tradeSide]
  );

  const activeSnap = mtfBundle.timeframes[activeTimeframe];
  const allStrategies = useMemo(
    () => evaluateModularStrategies(activeSnap, enabledStrategies),
    [activeSnap, enabledStrategies]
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

  const openRiskDollars = useMemo(
    () =>
      paperOrders
        .filter((o) => o.status === 'OPEN')
        .reduce((sum, o) => sum + Math.abs(o.entryPrice - o.stopLoss) * o.shares, 0),
    [paperOrders]
  );

  const riskStatus = useMemo(
    () =>
      assessRiskGuardrails({
        accountBalance: config.accountBalance,
        maxDailyLossPct: config.maxDailyLossPct,
        realizedDailyPnl,
        openPositionRiskDollars: openRiskDollars,
        proposedTradeRiskDollars: budget.actualRiskDollars,
        tradesPlacedToday: paperOrders.length,
        maxTradesPerDay: config.maxTradesPerDay,
        proposedRiskReward: decision.riskRewardRatio,
        minRiskReward: config.minRiskReward,
      }),
    [config, realizedDailyPnl, openRiskDollars, budget.actualRiskDollars, paperOrders.length, decision.riskRewardRatio]
  );

  const timeMachine = useMemo(
    () =>
      runTimeMachineSimulation(
        {
          startingCapital: config.accountBalance,
          winRatePct,
          rewardToRisk,
          riskPerTradePct: config.riskPerTradePct,
          tradesCount,
          simulations: 1000,
        },
        simSeed
      ),
    [config.accountBalance, config.riskPerTradePct, winRatePct, rewardToRisk, tradesCount, simSeed]
  );

  const scannerUniverse = useMemo(() => {
    const merged = SNAPSHOT_QUOTES.map((q) =>
      q.symbol === activeQuote.symbol ? activeQuote : q
    );
    if (!merged.some((q) => q.symbol === activeQuote.symbol)) {
      merged.unshift(activeQuote);
    }
    return scanUniverse(merged, scannerFilter);
  }, [activeQuote, scannerFilter]);

  const handleSymbolSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = symbolInput.trim().toUpperCase();
    if (cleaned) onSelectSymbol(cleaned);
  };

  const handlePlaceOrder = () => {
    if (!humanConfirmed || riskStatus.status === 'LOCKED' || budget.recommendedShares <= 0) return;
    onPlacePaperOrder({
      id: `ORD-${Date.now().toString().slice(-6)}`,
      symbol: activeQuote.symbol,
      currency: activeQuote.currency,
      side: tradeSide,
      shares: budget.recommendedShares,
      entryPrice: activeQuote.price,
      stopLoss: exitPlan.stopLoss,
      targetPrice: exitPlan.target2,
      notional: budget.positionValue,
      status: 'OPEN',
      createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      confirmedByHuman: true,
    });
    setHumanConfirmed(false);
  };

  const handleCreateAlert = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(alertThreshold);
    if (!Number.isFinite(val) || val <= 0) return;
    onAddAlert({
      id: `ALT-${Date.now().toString().slice(-5)}`,
      symbol: activeQuote.symbol,
      condition: alertCondition,
      threshold: val,
      active: true,
      createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    });
    setAlertThreshold('');
  };

  const earnings = SEED_EARNINGS_REPORTS[activeQuote.symbol];
  const newsItems = SEED_NEWS_CATALYSTS.filter(
    (n) => n.symbol === activeQuote.symbol || n.filingType === 'Macro'
  );
  const congressItems =
    congressFilter === 'ACTIVE'
      ? SEED_CONGRESS_DISCLOSURES.filter((c) => c.symbol === activeQuote.symbol)
      : SEED_CONGRESS_DISCLOSURES;

  const activeSkillMeta = SKILLS.find((s) => s.id === activeSkill) ?? SKILLS[0];

  return (
    <section
      id="workbench"
      className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-5"
    >
      {/* Top Symbol Search, Timeframe Selector & Live Quote Strip */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="flex flex-col gap-2">
          <form onSubmit={handleSymbolSubmit} className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[180px] sm:w-56">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={symbolInput}
                onChange={(e) => setSymbolInput(e.target.value.toUpperCase())}
                placeholder="Ticker (NVDA, TATACONSUM.NS)"
                aria-label="Search ticker symbol"
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-600 font-mono uppercase"
              />
            </div>

            <select
              value={activeTimeframe}
              onChange={(e) => onSelectTimeframe(e.target.value as TimeframeId)}
              aria-label="Active chart timeframe"
              className="px-2.5 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 font-mono"
            >
              {TIMEFRAMES.map((tf) => (
                <option key={tf} value={tf}>
                  {tf}
                </option>
              ))}
            </select>

            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Analyze
            </button>
            <button
              type="button"
              onClick={onRefreshQuote}
              aria-label="Refresh active market quote"
              className="p-2 border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${isLoadingQuote ? 'animate-spin' : ''}`} />
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-1 text-xs">
            {['NVDA', 'AAPL', 'TSLA', 'RELIANCE.NS', 'TATACONSUM.NS', 'HDFCBANK.NS'].map((sym) => (
              <button
                key={sym}
                type="button"
                onClick={() => {
                  setSymbolInput(sym);
                  onSelectSymbol(sym);
                }}
                className={`px-2 py-1 rounded-md border text-[11px] font-mono transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeQuote.symbol === sym
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-300'
                }`}
              >
                {sym}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-baseline justify-between lg:justify-end gap-5 min-w-0">
          <div className="min-w-0">
            <div className="text-lg font-display font-bold text-slate-900">
              {activeQuote.symbol}{' '}
              <span className="text-sm font-normal text-slate-500">· {activeQuote.name}</span>
            </div>
            <div className="text-xs text-slate-500 whitespace-nowrap truncate">
              {activeQuote.exchange || activeQuote.market} · {activeTimeframe} ·{' '}
              {mtfBundle.freshness.note}
            </div>
          </div>
          <div className="text-right tabular-nums">
            <div className="text-2xl font-mono font-bold text-slate-900">
              {curSym}
              {activeQuote.price.toFixed(2)}
            </div>
            <div
              className={`text-sm font-mono font-medium ${
                activeQuote.change >= 0 ? 'text-emerald-700' : 'text-red-600'
              }`}
            >
              {activeQuote.change >= 0 ? '+' : ''}
              {activeQuote.change.toFixed(2)} ({activeQuote.changePct >= 0 ? '+' : ''}
              {activeQuote.changePct.toFixed(2)}%)
            </div>
          </div>
        </div>
      </div>

      {quoteError && (
        <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{quoteError}</span>
        </div>
      )}

      {/* Intraday Chart */}
      <IntradayChart
        candles={activeQuote.candles}
        vwap={activeQuote.vwap}
        stopLoss={decision.stopLoss}
        targetPrice={decision.target2}
        currency={activeQuote.currency}
      />

      {/* Unified Skill & Intelligence Tab Rail */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">
            Trading Intelligence &amp; Desk Modules — {activeSkillMeta.label}
          </h2>
          <span className="text-xs font-mono text-slate-500">
            {activeSkillMeta.repoSlug}
          </span>
        </div>
        <div
          className="flex flex-wrap gap-1.5 bg-slate-100 p-1.5 rounded-lg"
          role="tablist"
          aria-label="Trading intelligence and day trader skills"
        >
          {SKILLS.map((skill) => {
            const Icon = skill.icon;
            const isActive = activeSkill === skill.id;
            return (
              <button
                key={skill.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveSkill(skill.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{skill.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active View */}
      <div className="min-h-[300px]">
        {(activeSkill === 'decision' ||
          activeSkill === 'mtf' ||
          activeSkill === 'strategies' ||
          activeSkill === 'opportunities') && (
          <TradingIntelligencePanels
            mode={activeSkill}
            decision={decision}
            bundle={mtfBundle}
            backtest={backtest}
            indices={indices}
            allStrategies={allStrategies}
            enabledStrategies={enabledStrategies}
            onToggleStrategy={onToggleStrategy}
            config={config}
            onUpdateConfig={onUpdateConfig}
            opportunities={opportunities}
            autoMonitor={autoMonitor}
            onToggleAutoMonitor={onToggleAutoMonitor}
            onClearOpportunities={onClearOpportunities}
            onSelectTimeframe={onSelectTimeframe}
          />
        )}

        {activeSkill === 'scanner' && (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {(['ALL', 'Momentum Breakout', 'VWAP Pullback', 'Oversold Bounce', 'Volume Surge'] as const).map(
                  (f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setScannerFilter(f)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        scannerFilter === f
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {f === 'ALL' ? 'All Setups' : f}
                    </button>
                  )
                )}
              </div>
              <span className="text-xs text-slate-500 tabular-nums">
                {scannerUniverse.length} symbols scanned
              </span>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold">Symbol</th>
                    <th className="py-2.5 px-3 font-semibold">Setup</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Price</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Change</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Rel Vol</th>
                    <th className="py-2.5 px-3 font-semibold text-right">RSI(14)</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {scannerUniverse.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-6 text-center text-slate-500">
                        No symbols currently match this setup filter. Select &quot;All Setups&quot; to inspect the full watchlist.
                      </td>
                    </tr>
                  ) : (
                    scannerUniverse.map((row) => (
                      <tr key={row.symbol} className="hover:bg-slate-50 transition-colors">
                        <td className="py-2.5 px-3">
                          <div className="font-mono font-semibold text-slate-900">{row.symbol}</div>
                          <div className="text-[11px] text-slate-500">{row.market} · {row.name}</div>
                        </td>
                        <td className="py-2.5 px-3 text-slate-700">{row.setupType}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900">
                          {row.currency === 'INR' ? '₹' : '$'}
                          {row.price.toFixed(2)}
                        </td>
                        <td
                          className={`py-2.5 px-3 text-right font-mono tabular-nums font-medium ${
                            row.changePct >= 0 ? 'text-emerald-700' : 'text-red-600'
                          }`}
                        >
                          {row.changePct >= 0 ? '+' : ''}
                          {row.changePct.toFixed(2)}%
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                          {row.relativeVolume.toFixed(2)}x
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                          {row.rsi14.toFixed(1)}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setSymbolInput(row.symbol);
                              onSelectSymbol(row.symbol);
                              setActiveSkill('decision');
                            }}
                            className="px-2.5 py-1 text-xs font-medium text-sky-700 hover:text-sky-900 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            Analyze
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeSkill === 'entry' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="border border-slate-200 rounded-lg p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <span className="text-xs font-semibold text-slate-600">Directional Bias</span>
                <span
                  className={`text-sm font-mono font-bold ${
                    entryPlan.bias === 'LONG'
                      ? 'text-emerald-700'
                      : entryPlan.bias === 'SHORT'
                        ? 'text-red-600'
                        : 'text-amber-700'
                  }`}
                >
                  {entryPlan.bias} ({entryPlan.readinessScore}% readiness)
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-slate-600">Ideal Pullback Zone</span>
                <span className="font-mono tabular-nums font-semibold text-slate-900">
                  {curSym}{entryPlan.entryZoneLow.toFixed(2)} – {curSym}{entryPlan.entryZoneHigh.toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-slate-600">VWAP Anchor</span>
                <span className="font-mono tabular-nums text-slate-900">
                  {curSym}{entryPlan.vwapPullback.toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-slate-600">Breakout Trigger</span>
                <span className="font-mono tabular-nums font-semibold text-sky-700">
                  {curSym}{entryPlan.breakoutTrigger.toFixed(2)}
                </span>
              </div>
            </div>

            <div className="border border-slate-200 rounded-lg p-4 flex flex-col gap-2.5">
              <div className="text-xs font-semibold text-slate-600 border-b border-slate-100 pb-2">
                Pre-Entry Confirmation Checklist
              </div>
              {entryPlan.checklist.map((item) => (
                <div key={item.label} className="flex items-start justify-between gap-3 text-xs">
                  <div>
                    <div className="font-medium text-slate-900">{item.label}</div>
                    <div className="text-slate-500">{item.detail}</div>
                  </div>
                  <span
                    className={`font-mono font-semibold shrink-0 ${
                      item.passed ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {item.passed ? 'PASS' : 'WATCH'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeSkill === 'exit' && (
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <span className="text-sm text-slate-600">
                Pre-commit stop-loss and 1.5R / 2R / 3R profit scale-out tiers before entering.
              </span>
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {(['BUY', 'SELL'] as const).map((side) => (
                  <button
                    key={side}
                    type="button"
                    onClick={() => setTradeSide(side)}
                    className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                      tradeSide === side
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {side} Setup
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div className="border border-slate-200 rounded-lg p-3">
                <div className="text-xs text-slate-500">Hard Stop Loss</div>
                <div className="text-base font-mono font-bold text-red-600 tabular-nums mt-1">
                  {curSym}{exitPlan.stopLoss.toFixed(2)}
                </div>
                <div className="text-[11px] text-slate-500 tabular-nums">
                  -{exitPlan.stopDistancePct.toFixed(2)}% (1.25 ATR)
                </div>
              </div>
              <div className="border border-slate-200 rounded-lg p-3">
                <div className="text-xs text-slate-500">Target 1 (1.5R)</div>
                <div className="text-base font-mono font-bold text-emerald-700 tabular-nums mt-1">
                  {curSym}{exitPlan.target1.toFixed(2)}
                </div>
                <div className="text-[11px] text-slate-500">Trim 33%</div>
              </div>
              <div className="border border-slate-200 rounded-lg p-3">
                <div className="text-xs text-slate-500">Target 2 (2.0R)</div>
                <div className="text-base font-mono font-bold text-emerald-700 tabular-nums mt-1">
                  {curSym}{exitPlan.target2.toFixed(2)}
                </div>
                <div className="text-[11px] text-slate-500">Trim 33%</div>
              </div>
              <div className="border border-slate-200 rounded-lg p-3">
                <div className="text-xs text-slate-500">Target 3 (3.0R)</div>
                <div className="text-base font-mono font-bold text-emerald-700 tabular-nums mt-1">
                  {curSym}{exitPlan.target3.toFixed(2)}
                </div>
                <div className="text-[11px] text-slate-500">Runner exit</div>
              </div>
              <div className="border border-slate-200 rounded-lg p-3">
                <div className="text-xs text-slate-500">Trailing ATR</div>
                <div className="text-base font-mono font-bold text-slate-900 tabular-nums mt-1">
                  ±{curSym}{exitPlan.trailingStopAtr.toFixed(2)}
                </div>
                <div className="text-[11px] text-slate-500">1.5x ATR trail</div>
              </div>
            </div>
          </div>
        )}

        {activeSkill === 'budget' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="border border-slate-200 rounded-lg p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="flex flex-col gap-1 text-xs font-medium text-slate-700">
                Account Capital ({curSym})
                <input
                  type="number"
                  min={100}
                  value={config.accountBalance}
                  onChange={(e) =>
                    onUpdateConfig({
                      ...config,
                      accountBalance: Math.max(0, Number(e.target.value)),
                    })
                  }
                  className="px-2.5 py-2 border border-slate-300 rounded-md font-mono tabular-nums text-sm text-slate-900"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-medium text-slate-700">
                Risk / Trade (%)
                <input
                  type="number"
                  step={0.1}
                  min={0.1}
                  max={10}
                  value={config.riskPerTradePct}
                  onChange={(e) =>
                    onUpdateConfig({
                      ...config,
                      riskPerTradePct: Math.max(0.1, Number(e.target.value)),
                    })
                  }
                  className="px-2.5 py-2 border border-slate-300 rounded-md font-mono tabular-nums text-sm text-slate-900"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-medium text-slate-700">
                Cash Buffer (%)
                <input
                  type="number"
                  min={0}
                  max={90}
                  value={config.cashBufferPct}
                  onChange={(e) =>
                    onUpdateConfig({
                      ...config,
                      cashBufferPct: Math.max(0, Number(e.target.value)),
                    })
                  }
                  className="px-2.5 py-2 border border-slate-300 rounded-md font-mono tabular-nums text-sm text-slate-900"
                />
              </label>
            </div>

            <div className="border border-slate-200 rounded-lg p-4 flex flex-col gap-2 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-600">Recommended Position Size</span>
                <span className="font-mono font-bold text-slate-900 tabular-nums">
                  {budget.recommendedShares} shares
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Position Value / Usable Power</span>
                <span className="font-mono tabular-nums text-slate-900">
                  {curSym}{budget.positionValue.toLocaleString()} / {curSym}
                  {budget.usableBuyingPower.toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Actual Dollar Risk at Stop</span>
                <span className="font-mono tabular-nums text-slate-900">
                  {curSym}{budget.actualRiskDollars.toFixed(2)} (cap {curSym}
                  {budget.maxDollarRisk.toFixed(2)})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Cash Remaining</span>
                <span className="font-mono tabular-nums text-emerald-700">
                  {curSym}{budget.cashRemaining.toLocaleString()}
                </span>
              </div>
              {budget.blockedReason && (
                <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded px-2.5 py-1.5 mt-1">
                  {budget.blockedReason}
                </div>
              )}
            </div>
          </div>
        )}

        {activeSkill === 'risk' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="border border-slate-200 rounded-lg p-4 grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1 text-xs font-medium text-slate-700">
                Daily Max Loss (%)
                <input
                  type="number"
                  step={0.5}
                  min={0.5}
                  max={25}
                  value={config.maxDailyLossPct}
                  onChange={(e) =>
                    onUpdateConfig({
                      ...config,
                      maxDailyLossPct: Math.max(0.5, Number(e.target.value)),
                    })
                  }
                  className="px-2.5 py-2 border border-slate-300 rounded-md font-mono tabular-nums text-sm text-slate-900"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-medium text-slate-700">
                Realized P&amp;L Today ({curSym})
                <input
                  type="number"
                  step={50}
                  value={realizedDailyPnl}
                  onChange={(e) => setRealizedDailyPnl(Number(e.target.value))}
                  className="px-2.5 py-2 border border-slate-300 rounded-md font-mono tabular-nums text-sm text-slate-900"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-medium text-slate-700">
                Max Trades / Day
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={config.maxTradesPerDay}
                  onChange={(e) =>
                    onUpdateConfig({
                      ...config,
                      maxTradesPerDay: Math.max(1, Number(e.target.value)),
                    })
                  }
                  className="px-2.5 py-2 border border-slate-300 rounded-md font-mono tabular-nums text-sm text-slate-900"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-medium text-slate-700">
                Min Risk : Reward
                <input
                  type="number"
                  step={0.1}
                  min={1}
                  max={5}
                  value={config.minRiskReward}
                  onChange={(e) =>
                    onUpdateConfig({
                      ...config,
                      minRiskReward: Math.max(1, Number(e.target.value)),
                    })
                  }
                  className="px-2.5 py-2 border border-slate-300 rounded-md font-mono tabular-nums text-sm text-slate-900"
                />
              </label>
            </div>

            <div className="border border-slate-200 rounded-lg p-4 flex flex-col gap-2 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Guardrail Status</span>
                <span
                  className={`font-mono font-bold ${
                    riskStatus.status === 'CLEAR'
                      ? 'text-emerald-700'
                      : riskStatus.status === 'CAUTION'
                        ? 'text-amber-700'
                        : 'text-red-600'
                  }`}
                >
                  {riskStatus.status}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Daily Loss Cap</span>
                <span className="font-mono tabular-nums text-slate-900">
                  {curSym}{riskStatus.dailyLossLimitDollars.toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Remaining Loss Budget</span>
                <span className="font-mono tabular-nums text-slate-900">
                  {curSym}{riskStatus.remainingLossBudget.toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Trades Remaining Today</span>
                <span className="font-mono tabular-nums text-slate-900">
                  {riskStatus.tradesRemainingToday} / {config.maxTradesPerDay}
                </span>
              </div>
              <div className="text-xs text-slate-600 pt-1 border-t border-slate-100">
                {riskStatus.reason}
              </div>
            </div>
          </div>
        )}

        {activeSkill === 'timemachine' && (
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 items-end">
              <label className="flex flex-col gap-1 text-xs font-medium text-slate-700">
                Win Rate (%)
                <input
                  type="number"
                  min={10}
                  max={90}
                  value={winRatePct}
                  onChange={(e) => setWinRatePct(Number(e.target.value))}
                  className="px-2.5 py-2 border border-slate-300 rounded-md font-mono tabular-nums text-sm"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-medium text-slate-700">
                Reward : Risk (R)
                <input
                  type="number"
                  step={0.1}
                  min={0.5}
                  max={6}
                  value={rewardToRisk}
                  onChange={(e) => setRewardToRisk(Number(e.target.value))}
                  className="px-2.5 py-2 border border-slate-300 rounded-md font-mono tabular-nums text-sm"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-medium text-slate-700">
                Trades Horizon
                <input
                  type="number"
                  min={10}
                  max={200}
                  value={tradesCount}
                  onChange={(e) => setTradesCount(Number(e.target.value))}
                  className="px-2.5 py-2 border border-slate-300 rounded-md font-mono tabular-nums text-sm"
                />
              </label>
              <button
                type="button"
                onClick={() => setSimSeed((prev) => prev + 1)}
                className="px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-md hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Re-Run 1,000 Paths
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="border border-slate-200 rounded-lg p-3">
                <div className="text-xs text-slate-500">Expectancy</div>
                <div
                  className={`text-base font-mono font-bold tabular-nums mt-1 ${
                    timeMachine.expectancyR >= 0 ? 'text-emerald-700' : 'text-red-600'
                  }`}
                >
                  {timeMachine.expectancyR >= 0 ? '+' : ''}
                  {timeMachine.expectancyR.toFixed(2)}R
                </div>
              </div>
              <div className="border border-slate-200 rounded-lg p-3">
                <div className="text-xs text-slate-500">Median Ending Equity</div>
                <div className="text-base font-mono font-bold text-slate-900 tabular-nums mt-1">
                  {curSym}{timeMachine.medianEndingCapital.toLocaleString()}
                </div>
              </div>
              <div className="border border-slate-200 rounded-lg p-3">
                <div className="text-xs text-slate-500">P10 – P90 Range</div>
                <div className="text-xs font-mono font-semibold text-slate-800 tabular-nums mt-2">
                  {curSym}{timeMachine.p10EndingCapital.toLocaleString()} – {curSym}
                  {timeMachine.p90EndingCapital.toLocaleString()}
                </div>
              </div>
              <div className="border border-slate-200 rounded-lg p-3">
                <div className="text-xs text-slate-500">Profit Odds · Med DD</div>
                <div className="text-sm font-mono font-bold text-slate-900 tabular-nums mt-1">
                  {timeMachine.profitProbabilityPct}% · -{timeMachine.medianMaxDrawdownPct}%
                </div>
              </div>
            </div>

            <div className="border border-slate-200 rounded-lg p-3 bg-slate-50">
              <div className="text-xs text-slate-500 mb-2">
                12 Sample Monte Carlo Equity Trajectories ({timeMachine.tradesCount} trades)
              </div>
              <svg viewBox="0 0 600 110" className="w-full h-28" role="img" aria-label="Monte Carlo equity simulation paths">
                {(() => {
                  const allVals = timeMachine.samplePaths.flat();
                  const minV = Math.min(...allVals);
                  const maxV = Math.max(...allVals);
                  const span = Math.max(maxV - minV, 1);
                  return timeMachine.samplePaths.map((path, idx) => {
                    const d = path
                      .map((val, step) => {
                        const x = (step / Math.max(1, path.length - 1)) * 590 + 5;
                        const y = 102 - ((val - minV) / span) * 94;
                        return `${step === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
                      })
                      .join(' ');
                    const isProfit = path[path.length - 1] >= config.accountBalance;
                    return (
                      <path
                        key={idx}
                        d={d}
                        fill="none"
                        stroke={isProfit ? '#16a34a' : '#dc2626'}
                        strokeOpacity="0.45"
                        strokeWidth="1.5"
                      />
                    );
                  });
                })()}
              </svg>
            </div>
          </div>
        )}

        {activeSkill === 'broker' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="border border-slate-200 rounded-lg p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-900">
                  Paper Order Ticket ({activeQuote.symbol})
                </span>
                <span className="text-xs font-mono text-slate-500">Paper Trading Default</span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="bg-slate-50 p-2.5 rounded border border-slate-200">
                  <div className="text-slate-500">Side &amp; Quantity</div>
                  <div className="font-mono font-bold text-slate-900 mt-0.5">
                    {tradeSide} {budget.recommendedShares} shares
                  </div>
                </div>
                <div className="bg-slate-50 p-2.5 rounded border border-slate-200">
                  <div className="text-slate-500">Entry / Stop / 2R Target</div>
                  <div className="font-mono font-bold text-slate-900 mt-0.5 tabular-nums">
                    {curSym}{activeQuote.price.toFixed(2)} / {curSym}{exitPlan.stopLoss.toFixed(2)} / {curSym}{exitPlan.target2.toFixed(2)}
                  </div>
                </div>
              </div>

              {riskStatus.status === 'LOCKED' ? (
                <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
                  Order execution blocked by Risk Manager: {riskStatus.reason}
                </div>
              ) : (
                <>
                  <label className="flex items-start gap-2.5 text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg p-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={humanConfirmed}
                      onChange={(e) => setHumanConfirmed(e.target.checked)}
                      className="mt-0.5"
                    />
                    <span>
                      Human Confirmation Gate: I explicitly approve placing this paper order with hard stop at{' '}
                      <strong className="font-mono">{curSym}{exitPlan.stopLoss.toFixed(2)}</strong>.
                    </span>
                  </label>
                  <button
                    type="button"
                    disabled={!humanConfirmed || budget.recommendedShares <= 0}
                    onClick={handlePlaceOrder}
                    className="px-4 py-2.5 bg-slate-900 text-white text-xs font-semibold rounded-lg hover:bg-slate-800 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  >
                    Confirm &amp; Submit Paper Order
                  </button>
                </>
              )}
            </div>

            <div className="border border-slate-200 rounded-lg p-4 flex flex-col gap-2">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <span className="text-sm font-semibold text-slate-900">Paper Order Ledger</span>
                <span className="text-xs text-slate-500 tabular-nums">{paperOrders.length} orders</span>
              </div>
              {paperOrders.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500">
                  No paper orders placed yet. Confirm a ticket on the left to test execution.
                </div>
              ) : (
                <div className="flex flex-col gap-2 max-h-52 overflow-y-auto">
                  {paperOrders.map((ord) => (
                    <div
                      key={ord.id}
                      className="flex items-center justify-between text-xs border border-slate-200 rounded-md px-3 py-2"
                    >
                      <div>
                        <div className="font-mono font-semibold text-slate-900">
                          {ord.side} {ord.shares} {ord.symbol} @ {ord.currency === 'INR' ? '₹' : '$'}
                          {ord.entryPrice.toFixed(2)}
                        </div>
                        <div className="text-[11px] text-slate-500 tabular-nums">
                          {ord.id} · {ord.createdAt} · Stop {ord.stopLoss.toFixed(2)} · {ord.status}
                        </div>
                      </div>
                      {ord.status === 'OPEN' && (
                        <button
                          type="button"
                          onClick={() => onClosePaperOrder(ord.id)}
                          className="text-xs font-medium text-sky-700 hover:underline cursor-pointer"
                        >
                          Close
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {activeSkill === 'news' && (
          <div className="flex flex-col gap-2">
            {newsItems.map((item) => (
              <div
                key={item.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border border-slate-200 rounded-lg px-4 py-3"
              >
                <div>
                  <div className="text-sm font-medium text-slate-900">{item.headline}</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {item.symbol} · {item.source} · {item.filingType} · {item.publishedAt}
                  </div>
                </div>
                <span
                  className={`text-xs font-mono font-semibold shrink-0 ${
                    item.impact === 'Positive'
                      ? 'text-emerald-700'
                      : item.impact === 'Negative'
                        ? 'text-red-600'
                        : 'text-slate-600'
                  }`}
                >
                  {item.impact}
                </span>
              </div>
            ))}
          </div>
        )}

        {activeSkill === 'alerts' && (
          <div className="flex flex-col gap-3">
            <form onSubmit={handleCreateAlert} className="flex flex-wrap items-center gap-2">
              <select
                value={alertCondition}
                onChange={(e) => setAlertCondition(e.target.value as PriceAlert['condition'])}
                aria-label="Alert condition"
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-900"
              >
                <option value="ABOVE">Price Above ({activeQuote.symbol})</option>
                <option value="BELOW">Price Below ({activeQuote.symbol})</option>
                <option value="RSI_ABOVE">RSI(14) Above</option>
                <option value="RSI_BELOW">RSI(14) Below</option>
              </select>
              <input
                type="number"
                step="0.01"
                value={alertThreshold}
                onChange={(e) => setAlertThreshold(e.target.value)}
                placeholder={`Threshold (e.g. ${(activeQuote.price * 1.02).toFixed(2)})`}
                aria-label="Alert threshold value"
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg font-mono w-48"
              />
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold bg-slate-900 text-white rounded-lg hover:bg-slate-800 cursor-pointer"
              >
                Create Alert
              </button>
            </form>

            {alerts.length === 0 ? (
              <div className="border border-slate-200 rounded-lg p-6 text-center text-xs text-slate-500">
                No active price alerts. Add a threshold above to monitor breakouts.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                {alerts.map((a) => (
                  <div key={a.id} className="flex items-center justify-between px-4 py-2.5 text-xs">
                    <div className="font-mono text-slate-900">
                      <strong>{a.symbol}</strong> · {a.condition} {a.threshold}
                      <span className="text-slate-500 font-sans ml-2">Added {a.createdAt}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemoveAlert(a.id)}
                      className="text-red-600 hover:underline font-medium cursor-pointer"
                    >
                      Delete
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeSkill === 'analyst' && (
          <div className="border border-slate-200 rounded-lg p-4">
            {earnings ? (
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <div>
                    <div className="text-sm font-semibold text-slate-900">
                      {earnings.symbol} · {earnings.quarter} XBRL Earnings Summary
                    </div>
                    <div className="text-xs text-slate-500">Reported {earnings.reportDate}</div>
                  </div>
                  <span className="text-xs font-mono text-emerald-700 font-semibold">
                    Implied Move ±{earnings.impliedMovePct}%
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div>
                    <div className="text-slate-500">EPS Est / Actual</div>
                    <div className="font-mono font-bold text-slate-900 mt-0.5 tabular-nums">
                      {earnings.epsEstimate} / {earnings.epsActual ?? '--'}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Revenue Est / Actual</div>
                    <div className="font-mono font-bold text-slate-900 mt-0.5 tabular-nums">
                      {earnings.revenueEstimateB}B / {earnings.revenueActualB ?? '--'}B
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Avg Post-Earnings Drift</div>
                    <div className="font-mono font-bold text-slate-900 mt-0.5 tabular-nums">
                      ±{earnings.historicalAvgMovePct}%
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Surprise</div>
                    <div className="font-mono font-bold text-emerald-700 mt-0.5 tabular-nums">
                      {earnings.epsActual
                        ? `+${(((earnings.epsActual - earnings.epsEstimate) / earnings.epsEstimate) * 100).toFixed(1)}%`
                        : 'Pending'}
                    </div>
                  </div>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">{earnings.summary}</p>
              </div>
            ) : (
              <div className="py-6 text-center text-xs text-slate-500">
                No cached quarterly filing for {activeQuote.symbol}. Switch to NVDA, AAPL, TSLA, or RELIANCE.NS to inspect XBRL earnings breakdowns.
              </div>
            )}
          </div>
        )}

        {activeSkill === 'congress' && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-600">
                Public House &amp; Senate periodic transaction reports
              </span>
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setCongressFilter('ALL')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer ${
                    congressFilter === 'ALL' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  All Filings
                </button>
                <button
                  type="button"
                  onClick={() => setCongressFilter('ACTIVE')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer ${
                    congressFilter === 'ACTIVE' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  {activeQuote.symbol} Only
                </button>
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2 px-3 font-semibold">Official</th>
                    <th className="py-2 px-3 font-semibold">Ticker</th>
                    <th className="py-2 px-3 font-semibold">Type</th>
                    <th className="py-2 px-3 font-semibold">Amount Range</th>
                    <th className="py-2 px-3 font-semibold text-right">Filed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {congressItems.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-slate-500">
                        No recent Congressional disclosures found for {activeQuote.symbol}.
                      </td>
                    </tr>
                  ) : (
                    congressItems.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50">
                        <td className="py-2 px-3 text-slate-900 font-medium">
                          {c.politician}{' '}
                          <span className="text-slate-500 font-normal">
                            ({c.party} · {c.chamber})
                          </span>
                        </td>
                        <td className="py-2 px-3 font-mono font-semibold text-slate-900">
                          {c.symbol}
                        </td>
                        <td
                          className={`py-2 px-3 font-medium ${
                            c.transactionType === 'Purchase' ? 'text-emerald-700' : 'text-red-600'
                          }`}
                        >
                          {c.transactionType}
                        </td>
                        <td className="py-2 px-3 font-mono tabular-nums text-slate-700">
                          {c.amountRange}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-500">
                          {c.filedDate}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
