import { NextRequest, NextResponse } from 'next/server';
import { computeATR, computeEMA, computeRSI, computeVWAP } from '@/lib/trading/engine';
import { SNAPSHOT_QUOTES } from '@/lib/trading/seed-data';
import type { CandlePoint, MarketQuote } from '@/lib/trading/types';

function synthesizeFallbackQuote(symbol: string): MarketQuote {
  const existing = SNAPSHOT_QUOTES.find((q) => q.symbol.toUpperCase() === symbol);
  if (existing) return existing;

  const isNse = symbol.endsWith('.NS') || symbol.endsWith('.BO');
  const base = SNAPSHOT_QUOTES[isNse ? 5 : 0];
  return {
    ...base,
    symbol,
    name: `${symbol} Market Snapshot`,
    market: isNse ? 'NSE' : 'US',
    currency: isNse ? 'INR' : 'USD',
    source: 'snapshot',
  };
}

export async function GET(req: NextRequest) {
  const rawSymbol = req.nextUrl.searchParams.get('symbol') || 'NVDA';
  const symbol = rawSymbol.trim().toUpperCase().replace(/[^A-Z0-9.\-^]/g, '').slice(0, 16) || 'NVDA';

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=15m&range=5d`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0',
      },
      next: { revalidate: 30 },
    });
    clearTimeout(timer);

    if (!res.ok) {
      return NextResponse.json(synthesizeFallbackQuote(symbol));
    }

    const payload = await res.json();
    const result = payload?.chart?.result?.[0];
    if (!result?.indicators?.quote?.[0]) {
      return NextResponse.json(synthesizeFallbackQuote(symbol));
    }

    const meta = result.meta ?? {};
    const timestamps: number[] = result.timestamp ?? [];
    const q = result.indicators.quote[0];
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
        typeof c === 'number'
      ) {
        const dt = new Date(timestamps[i] * 1000);
        const label = dt.toISOString().slice(11, 16);
        candles.push({
          time: label,
          open: Number(o.toFixed(2)),
          high: Number(h.toFixed(2)),
          low: Number(l.toFixed(2)),
          close: Number(c.toFixed(2)),
          volume: Math.round(v),
        });
      }
    }

    const recent = candles.slice(-28);
    if (recent.length < 4) {
      return NextResponse.json(synthesizeFallbackQuote(symbol));
    }

    const closes = recent.map((c) => c.close);
    const price = Number((meta.regularMarketPrice ?? closes[closes.length - 1]).toFixed(2));
    const prevClose = Number((meta.chartPreviousClose ?? recent[0].open).toFixed(2));
    const change = Number((price - prevClose).toFixed(2));
    const changePct = Number(((change / Math.max(prevClose, 0.01)) * 100).toFixed(2));
    const high = Math.max(...recent.map((c) => c.high));
    const low = Math.min(...recent.map((c) => c.low));
    const totalVol = recent.reduce((sum, c) => sum + c.volume, 0);
    const isNse = symbol.endsWith('.NS') || symbol.endsWith('.BO');

    const quote: MarketQuote = {
      symbol,
      name: meta.longName || meta.shortName || symbol,
      market: isNse ? 'NSE' : 'US',
      currency: meta.currency === 'INR' || isNse ? 'INR' : 'USD',
      price,
      change,
      changePct,
      open: recent[0].open,
      high: Number(high.toFixed(2)),
      low: Number(low.toFixed(2)),
      prevClose,
      volume: totalVol,
      avgVolume: Math.max(1, Math.round(totalVol * 0.85)),
      vwap: computeVWAP(recent),
      rsi14: computeRSI(closes, 14),
      ema9: computeEMA(closes, 9),
      ema21: computeEMA(closes, 21),
      atr14: computeATR(recent, 14),
      candles: recent,
      source: 'live',
      updatedAt: new Date().toISOString(),
    };

    return NextResponse.json(quote);
  } catch {
    return NextResponse.json(synthesizeFallbackQuote(symbol));
  }
}
