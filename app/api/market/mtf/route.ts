import { NextRequest, NextResponse } from 'next/server';
import { backtestDecisionEngine } from '@/lib/trading/decision';
import {
  fetchMarketIndicesContext,
  fetchMultiTimeframeMarketData,
} from '@/lib/trading/yahoo-fetch';
import type { TimeframeId } from '@/lib/trading/types';

const VALID_TIMEFRAMES = new Set<TimeframeId>([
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
]);

export async function GET(req: NextRequest) {
  const rawSymbol = req.nextUrl.searchParams.get('symbol') || 'NVDA';
  const rawTf = (req.nextUrl.searchParams.get('tf') || '5m') as TimeframeId;
  const activeTf: TimeframeId = VALID_TIMEFRAMES.has(rawTf) ? rawTf : '5m';

  const [{ bundle, quote }, indices] = await Promise.all([
    fetchMultiTimeframeMarketData(rawSymbol, activeTf),
    fetchMarketIndicesContext(),
  ]);

  const backtest = backtestDecisionEngine(quote.candles, quote.symbol, activeTf);

  return NextResponse.json({
    bundle,
    quote,
    backtest,
    indices,
  });
}
