'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import ExtensionCodeAndInstall from '@/components/ExtensionCodeAndInstall';
import ExtensionSimulator from '@/components/ExtensionSimulator';
import SkillWorkbench from '@/components/SkillWorkbench';
import { backtestDecisionEngine, evaluateTradingDecision } from '@/lib/trading/decision';
import { evaluateOpportunityFeedUpdate } from '@/lib/trading/opportunities';
import {
  DEFAULT_ALERTS,
  DEFAULT_EXTENSION_CONFIG,
  SEED_MARKET_INDICES,
  SNAPSHOT_QUOTES,
} from '@/lib/trading/seed-data';
import { analyzeTimeframeCandles, resampleCandles } from '@/lib/trading/strategies';
import type {
  BacktestMetrics,
  ExtensionConfig,
  MarketIndexSummary,
  MarketQuote,
  MultiTimeframeBundle,
  PaperOrder,
  PriceAlert,
  TechnicalSnapshot,
  TimeframeId,
  TradingOpportunity,
} from '@/lib/trading/types';

function buildInitialBundle(quote: MarketQuote, tf: TimeframeId): MultiTimeframeBundle {
  const snap = analyzeTimeframeCandles(tf, quote.candles, 'snapshot');
  const snap15 = analyzeTimeframeCandles('15m', quote.candles, 'snapshot');
  const snap30 = analyzeTimeframeCandles('30m', resampleCandles(quote.candles, 2), 'resampled');
  const empty = (id: TimeframeId) => analyzeTimeframeCandles(id, [], 'unavailable');
  const timeframes: Record<TimeframeId, TechnicalSnapshot> = {
    '1m': empty('1m'),
    '3m': empty('3m'),
    '5m': tf === '5m' ? snap : empty('5m'),
    '10m': empty('10m'),
    '15m': snap15,
    '30m': snap30,
    '1h': empty('1h'),
    '4h': empty('4h'),
    '1d': empty('1d'),
    '1wk': empty('1wk'),
  };

  return {
    symbol: quote.symbol,
    name: quote.name,
    exchange: quote.exchange ?? quote.market,
    currency: quote.currency,
    activeTimeframe: tf,
    freshness: {
      source: 'snapshot',
      lastBarTime: quote.candles[quote.candles.length - 1]?.time ?? '--',
      ageMinutes: 0,
      isFresh: false,
      note: 'Initial snapshot — click Analyze or wait for live feed',
    },
    timeframes,
  };
}

export default function HomePage() {
  const [activeSymbol, setActiveSymbol] = useState<string>(SNAPSHOT_QUOTES[0].symbol);
  const [activeTimeframe, setActiveTimeframe] = useState<TimeframeId>('5m');
  const [activeQuote, setActiveQuote] = useState<MarketQuote>(SNAPSHOT_QUOTES[0]);
  const requestSeqRef = useRef(0);
  const [mtfBundle, setMtfBundle] = useState<MultiTimeframeBundle>(() =>
    buildInitialBundle(SNAPSHOT_QUOTES[0], '5m')
  );
  const [backtest, setBacktest] = useState<BacktestMetrics | null>(() =>
    backtestDecisionEngine(SNAPSHOT_QUOTES[0].candles, SNAPSHOT_QUOTES[0].symbol, '5m')
  );
  const [indices, setIndices] = useState<MarketIndexSummary[]>(SEED_MARKET_INDICES);
  const [enabledStrategies, setEnabledStrategies] = useState<Record<string, boolean>>({});
  const [opportunities, setOpportunities] = useState<TradingOpportunity[]>([]);
  const [autoMonitor, setAutoMonitor] = useState(true);
  const [latestAlertNotice, setLatestAlertNotice] = useState<string | null>(null);

  const [isLoadingQuote, setIsLoadingQuote] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [config, setConfig] = useState<ExtensionConfig>(DEFAULT_EXTENSION_CONFIG);
  const [paperOrders, setPaperOrders] = useState<PaperOrder[]>([]);
  const [alerts, setAlerts] = useState<PriceAlert[]>(DEFAULT_ALERTS);
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadNotice, setDownloadNotice] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const savedOrders = localStorage.getItem('daytrader_paper_orders');
        if (savedOrders) setPaperOrders(JSON.parse(savedOrders));
        const savedAlerts = localStorage.getItem('daytrader_price_alerts');
        if (savedAlerts) setAlerts(JSON.parse(savedAlerts));
        const savedOpps = localStorage.getItem('daytrader_opportunities');
        if (savedOpps) setOpportunities(JSON.parse(savedOpps));
        const savedConfig = localStorage.getItem('daytrader_ext_config');
        if (savedConfig) setConfig({ ...DEFAULT_EXTENSION_CONFIG, ...JSON.parse(savedConfig) });
      } catch {
        // Ignore storage restrictions
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const decision = useMemo(
    () =>
      evaluateTradingDecision(mtfBundle, {
        weights: config.weights,
        enabledStrategies,
        tradingStyle: config.tradingStyle,
        accountBalance: config.accountBalance,
        maxDailyLossPct: config.maxDailyLossPct,
        tradesPlacedToday: paperOrders.length,
        maxTradesPerDay: config.maxTradesPerDay,
        minRiskReward: config.minRiskReward,
      }),
    [mtfBundle, config, enabledStrategies, paperOrders.length]
  );

  const fetchMultiTimeframeAnalysis = useCallback(
    async (symbol: string, tf: TimeframeId) => {
      const clean = symbol.trim().toUpperCase();
      if (!clean) return;
      const reqId = ++requestSeqRef.current;
      setActiveSymbol(clean);
      setIsLoadingQuote(true);
      setQuoteError(null);
      try {
        const res = await fetch(
          `/api/market/mtf?symbol=${encodeURIComponent(clean)}&tf=${encodeURIComponent(tf)}`
        );
        if (!res.ok) throw new Error('Unable to fetch MTF data');
        const payload = (await res.json()) as {
          bundle: MultiTimeframeBundle;
          quote: MarketQuote;
          backtest: BacktestMetrics;
          indices: MarketIndexSummary[];
        };
        if (reqId !== requestSeqRef.current) return;
        setActiveQuote(payload.quote);
        setMtfBundle(payload.bundle);
        setBacktest(payload.backtest);
        if (payload.indices?.length) setIndices(payload.indices);

        const nextDecision = evaluateTradingDecision(payload.bundle, {
          weights: config.weights,
          enabledStrategies,
          tradingStyle: config.tradingStyle,
          accountBalance: config.accountBalance,
          maxDailyLossPct: config.maxDailyLossPct,
          tradesPlacedToday: paperOrders.length,
          maxTradesPerDay: config.maxTradesPerDay,
          minRiskReward: config.minRiskReward,
        });

        setOpportunities((prev) => {
          const { nextFeed, newAlert } = evaluateOpportunityFeedUpdate(nextDecision, tf, prev);
          if (newAlert) {
            setLatestAlertNotice(
              `${newAlert.signal} ${newAlert.symbol} (${newAlert.timeframe}) — ${newAlert.eventType}`
            );
          }
          try {
            localStorage.setItem('daytrader_opportunities', JSON.stringify(nextFeed));
          } catch {
            // Ignore storage errors
          }
          return nextFeed;
        });
      } catch {
        if (reqId !== requestSeqRef.current) return;
        const fallback =
          SNAPSHOT_QUOTES.find((q) => q.symbol === clean) ?? SNAPSHOT_QUOTES[0];
        setActiveQuote(fallback);
        setMtfBundle(buildInitialBundle(fallback, tf));
        setQuoteError(`Using cached snapshot for ${clean}. Live BUY/SELL triggers paused.`);
      } finally {
        if (reqId === requestSeqRef.current) {
          setIsLoadingQuote(false);
        }
      }
    },
    [config, enabledStrategies, paperOrders.length]
  );

  // Initial live fetch on mount
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchMultiTimeframeAnalysis('NVDA', '5m');
    }, 50);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Optional periodic auto-monitoring when enabled
  useEffect(() => {
    if (!autoMonitor) return;
    const intervalMs = Math.max(15, config.analysisIntervalSec) * 1000;
    const id = window.setInterval(() => {
      void fetchMultiTimeframeAnalysis(activeSymbol, activeTimeframe);
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [autoMonitor, config.analysisIntervalSec, activeSymbol, activeTimeframe, fetchMultiTimeframeAnalysis]);

  const persistOrders = (next: PaperOrder[]) => {
    setPaperOrders(next);
    try {
      localStorage.setItem('daytrader_paper_orders', JSON.stringify(next));
    } catch {
      // Ignore quota
    }
  };

  const persistAlerts = (next: PriceAlert[]) => {
    setAlerts(next);
    try {
      localStorage.setItem('daytrader_price_alerts', JSON.stringify(next));
    } catch {
      // Ignore quota
    }
  };

  const handleUpdateConfig = (next: ExtensionConfig) => {
    setConfig(next);
    try {
      localStorage.setItem('daytrader_ext_config', JSON.stringify(next));
    } catch {
      // Ignore quota
    }
  };

  const handleDownloadZip = async () => {
    setIsDownloading(true);
    setDownloadNotice(null);
    try {
      const res = await fetch('/api/extension/download', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config),
      });
      if (!res.ok) throw new Error('Download failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'day-trader-extension-mv3.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setDownloadNotice('Downloaded day-trader-extension-mv3.zip (v2.0) — unzip and Load unpacked in chrome://extensions.');
    } catch {
      setDownloadNotice('Failed to package extension archive. Please retry.');
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 overflow-x-hidden">
      {/* Top Bar Contract: 1 row, 3 zones */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-[1440px] mx-auto px-6 py-3.5 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="text-lg font-display font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            DayTrader Desk
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a href="#workbench" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Workbench
            </a>
            <a href="#extension-preview" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Extension Preview
            </a>
            <a href="#package-files" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Package Files
            </a>
            <a href="#install-guide" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Install Guide
            </a>
          </nav>

          <button
            type="button"
            onClick={handleDownloadZip}
            disabled={isDownloading}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{isDownloading ? 'Packaging...' : 'Download Extension .zip'}</span>
          </button>
        </div>
      </header>

      <main id="top" className="max-w-[1440px] w-full mx-auto px-6 py-6 flex flex-col gap-6 flex-1">
        {/* Compact Hero & Context Strip */}
        <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 pb-5">
          <div className="max-w-2xl">
            <div className="text-xs font-medium text-slate-500 mb-1">
              Jakeschincariol/day-trader-skill · Real-Time Multi-Timeframe Trading Intelligence
            </div>
            <h1 className="text-2xl sm:text-3xl font-display font-bold tracking-tight text-slate-900 text-balance">
              1-Click Browser Extension for Real-Time Chart &amp; Multi-Timeframe Analysis
            </h1>
            <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
              Evaluates 10 timeframes (1m–1W), modular Trend/Momentum/Price Action/Volume strategies, risk guardrails, and deduplicated opportunity notifications—paired with your downloadable Chrome Manifest V3 package.
            </p>
          </div>
          <div className="flex flex-col gap-2 shrink-0">
            {latestAlertNotice && (
              <div
                role="status"
                className="text-xs font-medium text-sky-900 bg-sky-50 border border-sky-200 rounded-lg px-3.5 py-2"
              >
                {latestAlertNotice}
              </div>
            )}
            {downloadNotice && (
              <div
                role="status"
                className="text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3.5 py-2"
              >
                {downloadNotice}
              </div>
            )}
          </div>
        </section>

        {/* Main 2-Column Split: Trading Intelligence Workbench + v2.0 Extension Simulator */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <div className="xl:col-span-8 min-w-0">
            <SkillWorkbench
              activeQuote={activeQuote}
              mtfBundle={mtfBundle}
              decision={decision}
              backtest={backtest}
              indices={indices}
              activeTimeframe={activeTimeframe}
              onSelectTimeframe={(tf) => {
                setActiveTimeframe(tf);
                void fetchMultiTimeframeAnalysis(activeSymbol, tf);
              }}
              enabledStrategies={enabledStrategies}
              onToggleStrategy={(id) =>
                setEnabledStrategies((prev) => ({
                  ...prev,
                  [id]: prev[id] === false,
                }))
              }
              opportunities={opportunities}
              autoMonitor={autoMonitor}
              onToggleAutoMonitor={() => setAutoMonitor((v) => !v)}
              onClearOpportunities={() => {
                setOpportunities([]);
                try {
                  localStorage.removeItem('daytrader_opportunities');
                } catch {
                  // Ignore
                }
              }}
              isLoadingQuote={isLoadingQuote}
              quoteError={quoteError}
              onSelectSymbol={(sym) => void fetchMultiTimeframeAnalysis(sym, activeTimeframe)}
              onRefreshQuote={() => void fetchMultiTimeframeAnalysis(activeSymbol, activeTimeframe)}
              config={config}
              onUpdateConfig={handleUpdateConfig}
              paperOrders={paperOrders}
              onPlacePaperOrder={(order) => persistOrders([order, ...paperOrders])}
              onClosePaperOrder={(orderId) =>
                persistOrders(
                  paperOrders.map((o) =>
                    o.id === orderId ? { ...o, status: 'CLOSED' } : o
                  )
                )
              }
              alerts={alerts}
              onAddAlert={(alert) => persistAlerts([alert, ...alerts])}
              onRemoveAlert={(id) => persistAlerts(alerts.filter((a) => a.id !== id))}
            />
          </div>

          <div className="xl:col-span-4 min-w-0">
            <ExtensionSimulator
              activeQuote={activeQuote}
              activeTimeframe={activeTimeframe}
              mtfBundle={mtfBundle}
              decision={decision}
              opportunities={opportunities}
              config={config}
              onUpdateConfig={handleUpdateConfig}
              onSelectSymbol={(sym) => void fetchMultiTimeframeAnalysis(sym, activeTimeframe)}
              onDownloadZip={handleDownloadZip}
              isDownloading={isDownloading}
            />
          </div>
        </div>

        {/* Code Inspector + 3-Step Install Guide */}
        <ExtensionCodeAndInstall config={config} />
      </main>

      <footer className="border-t border-slate-200 bg-white mt-8">
        <div className="max-w-[1440px] mx-auto px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>DayTrader Desk v2.0 · Inspired by Jakeschincariol/day-trader-skill (MIT)</span>
          <span>Decision support &amp; paper trading only · Strategy agreement does not guarantee profit</span>
        </div>
      </footer>
    </div>
  );
}
