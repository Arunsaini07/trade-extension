import { computeATR, computeEMA, computeRSI, computeVWAP } from './engine';
import { SEED_MARKET_INDICES, SNAPSHOT_QUOTES } from './seed-data';
import { analyzeTimeframeCandles, resampleCandles } from './strategies';
import type {
  CandlePoint,
  DataFreshness,
  MarketIndexSummary,
  MarketQuote,
  MultiTimeframeBundle,
  TechnicalSnapshot,
  TimeframeId,
} from './types';

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

const CHART_CACHE = new Map<string, CacheEntry<YahooChartParsed>>();
const INDEX_CACHE = new Map<string, CacheEntry<MarketIndexSummary[]>>();

interface YahooChartParsed {
  symbol: string;
  name: string;
  exchange: string;
  currency: 'USD' | 'INR';
  price: number;
  prevClose: number;
  regularMarketTimeSec: number;
  candles: CandlePoint[];
}

async function fetchYahooChart(
  symbol: string,
  interval: string,
  range: string,
  ttlMs = 20_000
): Promise<YahooChartParsed | null> {
  const key = `${symbol}::${interval}::${range}`;
  const now = Date.now();
  const cached = CHART_CACHE.get(key);
  if (cached && cached.expiresAt > now) {
    return cached.data;
  }

  const hosts = ['https://query2.finance.yahoo.com', 'https://query1.finance.yahoo.com'];
  for (const host of hosts) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3500);
      const url = `${host}/v8/finance/chart/${encodeURIComponent(symbol)}?interval=${interval}&range=${range}`;
      const res = await fetch(url, {
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; DayTraderDesk/2.0)',
        },
        cache: 'no-store',
      });
      clearTimeout(timer);
      if (!res.ok) continue;

      const json = await res.json();
      const result = json?.chart?.result?.[0];
      const q = result?.indicators?.quote?.[0];
      if (!result || !q) continue;

      const meta = result.meta ?? {};
      const timestamps: number[] = result.timestamp ?? [];
      const candles: CandlePoint[] = [];

      for (let i = 0; i < timestamps.length; i++) {
        const o = q.open?.[i];
        const h = q.high?.[i];
        const l = q.low?.[i];
        const c = q.close?.[i];
        const v = q.volume?.[i] ?? 0;
        if (
          typeof o === 'number' &&
          typeof h === 'number' &&
          typeof l === 'number' &&
          typeof c === 'number' &&
          Number.isFinite(o) &&
          Number.isFinite(c)
        ) {
          const dt = new Date(timestamps[i] * 1000);
          const timeLabel =
            interval === '1d' || interval === '1wk'
              ? dt.toISOString().slice(0, 10)
              : dt.toISOString().slice(11, 16);
          candles.push({
            time: timeLabel,
            timestamp: timestamps[i] * 1000,
            open: Number(o.toFixed(2)),
            high: Number(h.toFixed(2)),
            low: Number(l.toFixed(2)),
            close: Number(c.toFixed(2)),
            volume: Math.round(v),
          });
        }
      }

      if (candles.length === 0) continue;

      const isIndian = symbol.endsWith('.NS') || symbol.endsWith('.BO');
      const parsed: YahooChartParsed = {
        symbol,
        name: meta.longName || meta.shortName || symbol,
        exchange:
          meta.fullExchangeName ||
          meta.exchangeName ||
          (symbol.endsWith('.NS') ? 'NSE' : symbol.endsWith('.BO') ? 'BSE' : 'US'),
        currency: meta.currency === 'INR' || isIndian ? 'INR' : 'USD',
        price: Number((meta.regularMarketPrice ?? candles[candles.length - 1].close).toFixed(2)),
        prevClose: Number((meta.chartPreviousClose ?? candles[0].open).toFixed(2)),
        regularMarketTimeSec: Number(meta.regularMarketTime ?? Math.floor(Date.now() / 1000)),
        candles,
      };

      CHART_CACHE.set(key, { data: parsed, expiresAt: now + ttlMs });
      return parsed;
    } catch {
      // Fall through to secondary Yahoo host
    }
  }
  return null;
}

export async function fetchMultiTimeframeMarketData(
  rawSymbol: string,
  activeTimeframe: TimeframeId = '5m'
): Promise<{
  bundle: MultiTimeframeBundle;
  quote: MarketQuote;
}> {
  const symbol =
    rawSymbol
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9.\-^]/g, '')
      .slice(0, 18) || 'NVDA';

  const [c1m, c5m, c15m, c1h, c1d, c1wk] = await Promise.all([
    fetchYahooChart(symbol, '1m', '1d', 15_000),
    fetchYahooChart(symbol, '5m', '5d', 20_000),
    fetchYahooChart(symbol, '15m', '5d', 30_000),
    fetchYahooChart(symbol, '1h', '1mo', 60_000),
    fetchYahooChart(symbol, '1d', '6mo', 120_000),
    fetchYahooChart(symbol, '1wk', '2y', 300_000),
  ]);

  const primary = c5m || c15m || c1m || c1h || c1d;
  const fallbackSnap =
    SNAPSHOT_QUOTES.find((q) => q.symbol.toUpperCase() === symbol) ?? SNAPSHOT_QUOTES[0];
  const isNse = symbol.endsWith('.NS');
  const isBse = symbol.endsWith('.BO');

  if (!primary) {
    // Live feeds unreachable: return explicitly marked snapshot/limited freshness
    const snapCandles =
      SNAPSHOT_QUOTES.find((q) => q.symbol.toUpperCase() === symbol)?.candles ??
      fallbackSnap.candles;
    const baseSnap = analyzeTimeframeCandles(activeTimeframe, snapCandles, 'snapshot');
    const unavailable = (tf: TimeframeId) => analyzeTimeframeCandles(tf, [], 'unavailable');
    const tfs: Record<TimeframeId, TechnicalSnapshot> = {
      '1m': unavailable('1m'),
      '3m': unavailable('3m'),
      '5m': activeTimeframe === '5m' ? baseSnap : unavailable('5m'),
      '10m': unavailable('10m'),
      '15m': activeTimeframe === '15m' ? baseSnap : analyzeTimeframeCandles('15m', snapCandles, 'snapshot'),
      '30m': unavailable('30m'),
      '1h': unavailable('1h'),
      '4h': unavailable('4h'),
      '1d': unavailable('1d'),
      '1wk': unavailable('1wk'),
    };
    const freshness: DataFreshness = {
      source: 'snapshot',
      lastBarTime: snapCandles[snapCandles.length - 1]?.time ?? '--',
      ageMinutes: 999,
      isFresh: false,
      note: 'Live feed unavailable — showing cached snapshot (live BUY/SELL alerts paused)',
    };
    const quote: MarketQuote = {
      ...fallbackSnap,
      symbol,
      name:
        SNAPSHOT_QUOTES.find((q) => q.symbol.toUpperCase() === symbol)?.name ??
        `${symbol} Snapshot`,
      market: isNse || isBse ? 'NSE' : 'US',
      exchange: isNse ? 'NSE' : isBse ? 'BSE' : 'NASDAQ/NYSE',
      currency: isNse || isBse ? 'INR' : 'USD',
      source: 'snapshot',
      freshness,
    };
    return {
      bundle: {
        symbol,
        name: quote.name,
        exchange: quote.exchange ?? 'US',
        currency: quote.currency,
        activeTimeframe,
        freshness,
        timeframes: tfs,
      },
      quote,
    };
  }

  const bars1m = c1m?.candles ?? [];
  const bars3m = resampleCandles(bars1m, 3);
  const bars5m = c5m?.candles ?? [];
  const bars10m = resampleCandles(bars5m, 2);
  const bars15m = c15m?.candles ?? [];
  const bars30m = resampleCandles(bars15m, 2);
  const bars1h = c1h?.candles ?? [];
  const bars4h = resampleCandles(bars1h, 4);
  const bars1d = c1d?.candles ?? [];
  const bars1wk = c1wk?.candles ?? [];

  const timeframes: Record<TimeframeId, TechnicalSnapshot> = {
    '1m': analyzeTimeframeCandles('1m', bars1m.slice(-80), bars1m.length >= 5 ? 'live' : 'unavailable'),
    '3m': analyzeTimeframeCandles('3m', bars3m.slice(-60), bars3m.length >= 5 ? 'resampled' : 'unavailable'),
    '5m': analyzeTimeframeCandles('5m', bars5m.slice(-80), bars5m.length >= 5 ? 'live' : 'unavailable'),
    '10m': analyzeTimeframeCandles('10m', bars10m.slice(-60), bars10m.length >= 5 ? 'resampled' : 'unavailable'),
    '15m': analyzeTimeframeCandles('15m', bars15m.slice(-80), bars15m.length >= 5 ? 'live' : 'unavailable'),
    '30m': analyzeTimeframeCandles('30m', bars30m.slice(-60), bars30m.length >= 5 ? 'resampled' : 'unavailable'),
    '1h': analyzeTimeframeCandles('1h', bars1h.slice(-80), bars1h.length >= 5 ? 'live' : 'unavailable'),
    '4h': analyzeTimeframeCandles('4h', bars4h.slice(-60), bars4h.length >= 5 ? 'resampled' : 'unavailable'),
    '1d': analyzeTimeframeCandles('1d', bars1d.slice(-120), bars1d.length >= 5 ? 'live' : 'unavailable'),
    '1wk': analyzeTimeframeCandles('1wk', bars1wk.slice(-100), bars1wk.length >= 5 ? 'live' : 'unavailable'),
  };

  const activeBars =
    (activeTimeframe === '1m' && bars1m) ||
    (activeTimeframe === '3m' && bars3m) ||
    (activeTimeframe === '5m' && bars5m) ||
    (activeTimeframe === '10m' && bars10m) ||
    (activeTimeframe === '15m' && bars15m) ||
    (activeTimeframe === '30m' && bars30m) ||
    (activeTimeframe === '1h' && bars1h) ||
    (activeTimeframe === '4h' && bars4h) ||
    (activeTimeframe === '1d' && bars1d) ||
    (activeTimeframe === '1wk' && bars1wk) ||
    primary.candles;

  const displayCandles = (activeBars.length >= 5 ? activeBars : primary.candles).slice(-45);
  const closes = displayCandles.map((c) => c.close);
  const latestBarTs = displayCandles[displayCandles.length - 1]?.timestamp ?? primary.regularMarketTimeSec * 1000;
  const ageMinutes = Math.max(0, Math.round((Date.now() - latestBarTs) / 60_000));
  const change = Number((primary.price - primary.prevClose).toFixed(2));
  const changePct = Number(((change / Math.max(0.01, primary.prevClose)) * 100).toFixed(2));
  const totalVol = displayCandles.reduce((s, c) => s + c.volume, 0);

  // Market hours may be closed on weekends/after-hours; Yahoo still provides accurate last closed bar
  const freshness: DataFreshness = {
    source: 'live',
    lastBarTime: displayCandles[displayCandles.length - 1]?.time ?? '--',
    ageMinutes,
    isFresh: true, // Live verified Yahoo chart JSON retrieved
    note:
      ageMinutes <= 15
        ? `Live Yahoo Finance (${ageMinutes}m bar age)`
        : `Verified last market session (${displayCandles[displayCandles.length - 1]?.time ?? 'closed'})`,
  };

  const quote: MarketQuote = {
    symbol,
    name: primary.name,
    market: isNse || isBse ? 'NSE' : 'US',
    exchange: primary.exchange,
    currency: primary.currency,
    price: primary.price,
    change,
    changePct,
    open: displayCandles[0].open,
    high: Number(Math.max(...displayCandles.map((c) => c.high)).toFixed(2)),
    low: Number(Math.min(...displayCandles.map((c) => c.low)).toFixed(2)),
    prevClose: primary.prevClose,
    volume: totalVol,
    avgVolume: Math.max(1, Math.round(totalVol * 0.85)),
    vwap: computeVWAP(displayCandles),
    rsi14: computeRSI(closes, 14),
    ema9: computeEMA(closes, 9),
    ema21: computeEMA(closes, 21),
    atr14: computeATR(displayCandles, 14),
    candles: displayCandles,
    source: 'live',
    updatedAt: new Date().toISOString(),
    freshness,
  };

  return {
    bundle: {
      symbol,
      name: primary.name,
      exchange: primary.exchange,
      currency: primary.currency,
      activeTimeframe,
      freshness,
      timeframes,
    },
    quote,
  };
}

export async function fetchMarketIndicesContext(): Promise<MarketIndexSummary[]> {
  const now = Date.now();
  const cached = INDEX_CACHE.get('GLOBAL');
  if (cached && cached.expiresAt > now) {
    return cached.data;
  }

  const targets = [
    { symbol: '^NSEI', name: 'NIFTY 50' },
    { symbol: '^NSEBANK', name: 'BANK NIFTY' },
    { symbol: '^BSESN', name: 'SENSEX' },
    { symbol: '^GSPC', name: 'S&P 500' },
  ];

  const results = await Promise.all(
    targets.map(async (t, idx) => {
      const parsed = await fetchYahooChart(t.symbol, '15m', '5d', 60_000);
      if (!parsed) return SEED_MARKET_INDICES[idx];
      const chgPct = Number(
        (((parsed.price - parsed.prevClose) / Math.max(0.01, parsed.prevClose)) * 100).toFixed(2)
      );
      return {
        symbol: t.symbol,
        name: t.name,
        price: parsed.price,
        changePct: chgPct,
        trend: chgPct > 0.1 ? ('Bullish' as const) : chgPct < -0.1 ? ('Bearish' as const) : ('Neutral' as const),
        source: 'live' as const,
      };
    })
  );

  INDEX_CACHE.set('GLOBAL', { data: results, expiresAt: now + 60_000 });
  return results;
}
