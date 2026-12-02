'use client';

import React, { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import ExtensionCodeAndInstall from '@/components/ExtensionCodeAndInstall';
import ExtensionSimulator from '@/components/ExtensionSimulator';
import SkillWorkbench from '@/components/SkillWorkbench';
import {
  DEFAULT_ALERTS,
  DEFAULT_EXTENSION_CONFIG,
  SNAPSHOT_QUOTES,
} from '@/lib/trading/seed-data';
import type {
  ExtensionConfig,
  MarketQuote,
  PaperOrder,
  PriceAlert,
} from '@/lib/trading/types';

export default function HomePage() {
  const [activeQuote, setActiveQuote] = useState<MarketQuote>(SNAPSHOT_QUOTES[0]);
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
        const savedConfig = localStorage.getItem('daytrader_ext_config');
        if (savedConfig) setConfig({ ...DEFAULT_EXTENSION_CONFIG, ...JSON.parse(savedConfig) });
      } catch {
        // Ignore storage access restrictions
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const persistOrders = (next: PaperOrder[]) => {
    setPaperOrders(next);
    try {
      localStorage.setItem('daytrader_paper_orders', JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  };

  const persistAlerts = (next: PriceAlert[]) => {
    setAlerts(next);
    try {
      localStorage.setItem('daytrader_price_alerts', JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  };

  const handleUpdateConfig = (next: ExtensionConfig) => {
    setConfig(next);
    try {
      localStorage.setItem('daytrader_ext_config', JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  };

  const fetchQuote = async (symbol: string) => {
    const clean = symbol.trim().toUpperCase();
    if (!clean) return;
    setIsLoadingQuote(true);
    setQuoteError(null);
    try {
      const res = await fetch(`/api/market/quote?symbol=${encodeURIComponent(clean)}`);
      if (!res.ok) throw new Error('Unable to fetch quote');
      const data = (await res.json()) as MarketQuote;
      setActiveQuote(data);
    } catch {
      const fallback =
        SNAPSHOT_QUOTES.find((q) => q.symbol === clean) ?? SNAPSHOT_QUOTES[0];
      setActiveQuote(fallback);
      setQuoteError(`Using cached snapshot for ${clean}.`);
    } finally {
      setIsLoadingQuote(false);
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
      setDownloadNotice('Downloaded day-trader-extension-mv3.zip — unzip and Load unpacked in chrome://extensions.');
    } catch {
      setDownloadNotice('Failed to package extension archive. Please retry.');
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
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
            <a
              href="#workbench"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Workbench
            </a>
            <a
              href="#extension-preview"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Extension Preview
            </a>
            <a
              href="#package-files"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Package Files
            </a>
            <a
              href="#install-guide"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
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
              Jakeschincariol/day-trader-skill · Manifest V3 Browser Extension Builder
            </div>
            <h1 className="text-2xl sm:text-3xl font-display font-bold tracking-tight text-slate-900 text-balance">
              1-Click Browser Extension for Disciplined Day Trading
            </h1>
            <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
              Test all 11 skills live below—Entry Timer, Exit Planner, Risk &amp; Budget Sizing, Monte Carlo Time Machine, and Paper Orders—then download your ready-to-load Chrome extension zip.
            </p>
          </div>
          {downloadNotice && (
            <div
              role="status"
              className="text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3.5 py-2.5 shrink-0"
            >
              {downloadNotice}
            </div>
          )}
        </section>

        {/* Main 2-Column Split: 11-Skill Workbench + Live 1-Click Extension Simulator */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <div className="xl:col-span-8 min-w-0">
            <SkillWorkbench
              activeQuote={activeQuote}
              isLoadingQuote={isLoadingQuote}
              quoteError={quoteError}
              onSelectSymbol={fetchQuote}
              onRefreshQuote={() => fetchQuote(activeQuote.symbol)}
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
              config={config}
              onUpdateConfig={handleUpdateConfig}
              onSelectSymbol={fetchQuote}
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
          <span>DayTrader Desk · Inspired by Jakeschincariol/day-trader-skill (MIT)</span>
          <span>Paper-trading &amp; risk discipline tool only · No autonomous order execution</span>
        </div>
      </footer>
    </div>
  );
}
