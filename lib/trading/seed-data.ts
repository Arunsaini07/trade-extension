import { computeATR, computeEMA, computeRSI, computeVWAP } from './engine';
import type {
  CandlePoint,
  CongressDisclosure,
  EarningsReport,
  ExtensionConfig,
  MarketQuote,
  MarketRegion,
  NewsCatalyst,
  PriceAlert,
} from './types';

function buildDeterministicCandles(
  basePrice: number,
  drift: number,
  volatility: number,
  baseVolume: number
): CandlePoint[] {
  const times = [
    '09:30', '09:45', '10:00', '10:15', '10:30', '10:45',
    '11:00', '11:15', '11:30', '11:45', '12:00', '12:15',
    '12:30', '12:45', '13:00', '13:15', '13:30', '13:45',
    '14:00', '14:15', '14:30', '14:45', '15:00', '15:15',
  ];
  const candles: CandlePoint[] = [];
  let cursor = basePrice;

  for (let i = 0; i < times.length; i++) {
    const wave = Math.sin(i * 0.72) * volatility * 0.6 + Math.cos(i * 0.35) * volatility * 0.4;
    const open = Number(cursor.toFixed(2));
    const close = Number((cursor + drift + wave).toFixed(2));
    const high = Number((Math.max(open, close) + volatility * 0.55).toFixed(2));
    const low = Number((Math.min(open, close) - volatility * 0.48).toFixed(2));
    const volume = Math.round(baseVolume * (0.85 + ((i % 5) * 0.18)));
    candles.push({ time: times[i], open, high, low, close, volume });
    cursor = close;
  }

  return candles;
}

function makeQuote(params: {
  symbol: string;
  name: string;
  market: MarketRegion;
  basePrice: number;
  prevClose: number;
  drift: number;
  volatility: number;
  avgVolume: number;
  volumeMultiplier: number;
}): MarketQuote {
  const candles = buildDeterministicCandles(
    params.basePrice,
    params.drift,
    params.volatility,
    Math.round((params.avgVolume / 24) * params.volumeMultiplier)
  );
  const closes = candles.map((c) => c.close);
  const latest = candles[candles.length - 1];
  const high = Math.max(...candles.map((c) => c.high));
  const low = Math.min(...candles.map((c) => c.low));
  const volume = candles.reduce((s, c) => s + c.volume, 0);
  const change = Number((latest.close - params.prevClose).toFixed(2));
  const changePct = Number(((change / params.prevClose) * 100).toFixed(2));

  return {
    symbol: params.symbol,
    name: params.name,
    market: params.market,
    currency: params.market === 'NSE' ? 'INR' : 'USD',
    price: latest.close,
    change,
    changePct,
    open: candles[0].open,
    high: Number(high.toFixed(2)),
    low: Number(low.toFixed(2)),
    prevClose: params.prevClose,
    volume,
    avgVolume: params.avgVolume,
    vwap: computeVWAP(candles),
    rsi14: computeRSI(closes, 14),
    ema9: computeEMA(closes, 9),
    ema21: computeEMA(closes, 21),
    atr14: computeATR(candles, 14),
    candles,
    source: 'snapshot',
    updatedAt: '2026-12-02T15:15:00Z',
  };
}

export const SNAPSHOT_QUOTES: MarketQuote[] = [
  makeQuote({
    symbol: 'NVDA',
    name: 'NVIDIA Corporation',
    market: 'US',
    basePrice: 138.4,
    prevClose: 137.1,
    drift: 0.22,
    volatility: 0.95,
    avgVolume: 215_000_000,
    volumeMultiplier: 1.42,
  }),
  makeQuote({
    symbol: 'AAPL',
    name: 'Apple Inc.',
    market: 'US',
    basePrice: 234.8,
    prevClose: 234.2,
    drift: 0.08,
    volatility: 0.65,
    avgVolume: 48_000_000,
    volumeMultiplier: 1.15,
  }),
  makeQuote({
    symbol: 'TSLA',
    name: 'Tesla, Inc.',
    market: 'US',
    basePrice: 342.1,
    prevClose: 336.5,
    drift: 0.34,
    volatility: 1.85,
    avgVolume: 92_000_000,
    volumeMultiplier: 1.56,
  }),
  makeQuote({
    symbol: 'SPY',
    name: 'SPDR S&P 500 ETF',
    market: 'US',
    basePrice: 598.6,
    prevClose: 597.8,
    drift: 0.07,
    volatility: 0.55,
    avgVolume: 56_000_000,
    volumeMultiplier: 1.08,
  }),
  makeQuote({
    symbol: 'AMD',
    name: 'Advanced Micro Devices',
    market: 'US',
    basePrice: 141.9,
    prevClose: 144.4,
    drift: -0.14,
    volatility: 1.05,
    avgVolume: 51_000_000,
    volumeMultiplier: 1.31,
  }),
  makeQuote({
    symbol: 'RELIANCE.NS',
    name: 'Reliance Industries Ltd.',
    market: 'NSE',
    basePrice: 1296.0,
    prevClose: 1284.5,
    drift: 0.95,
    volatility: 4.8,
    avgVolume: 11_400_000,
    volumeMultiplier: 1.38,
  }),
  makeQuote({
    symbol: 'TCS.NS',
    name: 'Tata Consultancy Services',
    market: 'NSE',
    basePrice: 4182.0,
    prevClose: 4165.0,
    drift: 1.4,
    volatility: 12.5,
    avgVolume: 2_350_000,
    volumeMultiplier: 1.18,
  }),
  makeQuote({
    symbol: 'HDFCBANK.NS',
    name: 'HDFC Bank Limited',
    market: 'NSE',
    basePrice: 1748.0,
    prevClose: 1756.0,
    drift: -0.25,
    volatility: 5.9,
    avgVolume: 14_200_000,
    volumeMultiplier: 1.24,
  }),
  makeQuote({
    symbol: 'TATAMOTORS.NS',
    name: 'Tata Motors Limited',
    market: 'NSE',
    basePrice: 814.5,
    prevClose: 801.0,
    drift: 0.72,
    volatility: 3.4,
    avgVolume: 13_800_000,
    volumeMultiplier: 1.48,
  }),
];

export const SEED_NEWS_CATALYSTS: NewsCatalyst[] = [
  {
    id: 'n1',
    symbol: 'NVDA',
    headline: 'SEC Form 8-K: Data center supply chain capacity expansion agreement disclosed',
    source: 'SEC EDGAR',
    publishedAt: '14m ago',
    filingType: '8-K',
    impact: 'Positive',
  },
  {
    id: 'n2',
    symbol: 'TSLA',
    headline: 'Weekly delivery run-rate surpasses consensus estimates across Shanghai & Austin lines',
    source: 'MarketWire',
    publishedAt: '38m ago',
    filingType: 'News',
    impact: 'Positive',
  },
  {
    id: 'n3',
    symbol: 'AMD',
    headline: 'Memory controller margin guidance trimmed slightly ahead of Q4 product ramp',
    source: 'StreetBrief',
    publishedAt: '1h ago',
    filingType: 'News',
    impact: 'Negative',
  },
  {
    id: 'n4',
    symbol: 'RELIANCE.NS',
    headline: 'NSE Exchange Filing: Retail & digital services capex cycle completion update',
    source: 'NSE Filings',
    publishedAt: '2h ago',
    filingType: '8-K',
    impact: 'Positive',
  },
  {
    id: 'n5',
    symbol: 'SPY',
    headline: 'Treasury 10Y auction clears 1.4 bps through when-issued yield; intraday breadth firms',
    source: 'Macro Desk',
    publishedAt: '2h ago',
    filingType: 'Macro',
    impact: 'Positive',
  },
  {
    id: 'n6',
    symbol: 'AAPL',
    headline: 'Services gross margin stability reaffirmed in institutional channel check',
    source: 'MarketWire',
    publishedAt: '3h ago',
    filingType: 'News',
    impact: 'Neutral',
  },
];

export const SEED_EARNINGS_REPORTS: Record<string, EarningsReport> = {
  NVDA: {
    symbol: 'NVDA',
    quarter: 'Q3 FY26',
    reportDate: 'Nov 19, 2026',
    epsEstimate: 0.84,
    epsActual: 0.91,
    revenueEstimateB: 37.2,
    revenueActualB: 39.4,
    impliedMovePct: 7.4,
    historicalAvgMovePct: 6.8,
    summary: 'Gross margin held at 74.6% with sequential hyperscaler compute demand outpacing supply.',
  },
  AAPL: {
    symbol: 'AAPL',
    quarter: 'Q4 FY26',
    reportDate: 'Oct 30, 2026',
    epsEstimate: 1.61,
    epsActual: 1.66,
    revenueEstimateB: 94.5,
    revenueActualB: 96.1,
    impliedMovePct: 4.1,
    historicalAvgMovePct: 3.6,
    summary: 'Services revenue hit a new quarterly record (+14% YoY); hardware replacement cycle steady.',
  },
  TSLA: {
    symbol: 'TSLA',
    quarter: 'Q3 2026',
    reportDate: 'Oct 22, 2026',
    epsEstimate: 0.62,
    epsActual: 0.71,
    revenueEstimateB: 25.6,
    revenueActualB: 26.3,
    impliedMovePct: 9.2,
    historicalAvgMovePct: 8.7,
    summary: 'Energy storage deployments doubled YoY while automotive ex-credits margin expanded 180 bps.',
  },
  'RELIANCE.NS': {
    symbol: 'RELIANCE.NS',
    quarter: 'Q2 FY27',
    reportDate: 'Oct 18, 2026',
    epsEstimate: 28.4,
    epsActual: 29.8,
    revenueEstimateB: 2410.0,
    revenueActualB: 2465.0,
    impliedMovePct: 3.5,
    historicalAvgMovePct: 2.9,
    summary: 'Jio ARPU expansion and retail EBITDA margin offset softer O2C refining cracks.',
  },
};

export const SEED_CONGRESS_DISCLOSURES: CongressDisclosure[] = [
  {
    id: 'c1',
    politician: 'Nancy Pelosi',
    chamber: 'House',
    party: 'D',
    symbol: 'NVDA',
    transactionType: 'Purchase',
    amountRange: '$500,001 - $1,000,000',
    filedDate: '2026-11-24',
    transactionDate: '2026-11-14',
  },
  {
    id: 'c2',
    politician: 'Tommy Tuberville',
    chamber: 'Senate',
    party: 'R',
    symbol: 'AAPL',
    transactionType: 'Sale',
    amountRange: '$50,001 - $100,000',
    filedDate: '2026-11-21',
    transactionDate: '2026-11-10',
  },
  {
    id: 'c3',
    politician: 'Josh Gottheimer',
    chamber: 'House',
    party: 'D',
    symbol: 'MSFT',
    transactionType: 'Purchase',
    amountRange: '$15,001 - $50,000',
    filedDate: '2026-11-19',
    transactionDate: '2026-11-08',
  },
  {
    id: 'c4',
    politician: 'Mark Green',
    chamber: 'House',
    party: 'R',
    symbol: 'TSLA',
    transactionType: 'Purchase',
    amountRange: '$100,001 - $250,000',
    filedDate: '2026-11-15',
    transactionDate: '2026-11-02',
  },
  {
    id: 'c5',
    politician: 'Ro Khanna',
    chamber: 'House',
    party: 'D',
    symbol: 'AMD',
    transactionType: 'Purchase',
    amountRange: '$15,001 - $50,000',
    filedDate: '2026-11-12',
    transactionDate: '2026-10-30',
  },
];

export const DEFAULT_ALERTS: PriceAlert[] = [
  {
    id: 'a1',
    symbol: 'NVDA',
    condition: 'ABOVE',
    threshold: 145.0,
    active: true,
    createdAt: '09:35',
  },
  {
    id: 'a2',
    symbol: 'RELIANCE.NS',
    condition: 'ABOVE',
    threshold: 1320.0,
    active: true,
    createdAt: '10:10',
  },
];

export const DEFAULT_EXTENSION_CONFIG: ExtensionConfig = {
  defaultMarket: 'US',
  accountBalance: 25000,
  riskPerTradePct: 1.0,
  cashBufferPct: 20,
  maxDailyLossPct: 3.0,
  maxTradesPerDay: 5,
  minRiskReward: 1.5,
  analysisIntervalSec: 30,
  tradingStyle: 'Intraday',
  weights: {
    trend: 25,
    priceAction: 20,
    momentum: 20,
    volume: 15,
    multiTimeframe: 20,
  },
  autoDetectTicker: true,
  enableSidePanel: true,
  enableNotifications: true,
  apiBridgeUrl: '',
};

export const SEED_MARKET_INDICES = [
  { symbol: '^NSEI', name: 'NIFTY 50', price: 24385.4, changePct: 0.42, trend: 'Bullish' as const, source: 'snapshot' as const },
  { symbol: '^NSEBANK', name: 'BANK NIFTY', price: 52190.15, changePct: 0.28, trend: 'Bullish' as const, source: 'snapshot' as const },
  { symbol: '^BSESN', name: 'SENSEX', price: 80142.8, changePct: 0.36, trend: 'Bullish' as const, source: 'snapshot' as const },
  { symbol: '^GSPC', name: 'S&P 500', price: 6042.15, changePct: 0.31, trend: 'Bullish' as const, source: 'snapshot' as const },
];
