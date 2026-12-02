import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeTimeframeCandles,
  computeADX,
  computeBollingerBands,
  computeMACD,
  computeStochastic,
  computeSupertrend,
  detectCandlestickPatterns,
  resampleCandles,
} from './strategies';
import {
  backtestDecisionEngine,
  DEFAULT_STRATEGY_WEIGHTS,
  evaluateTradingDecision,
} from './decision';
import { evaluateOpportunityFeedUpdate } from './opportunities';
import { SNAPSHOT_QUOTES } from './seed-data';
import type { CandlePoint, MultiTimeframeBundle, TimeframeId } from './types';

function makeBullishTrendCandles(count = 40): CandlePoint[] {
  const out: CandlePoint[] = [];
  let price = 100;
  for (let i = 0; i < count; i++) {
    const open = Number(price.toFixed(2));
    const close = Number((price + 0.65).toFixed(2));
    const high = Number((close + 0.35).toFixed(2));
    const low = Number((open - 0.2).toFixed(2));
    out.push({
      time: `10:${String(i).padStart(2, '0')}`,
      open,
      high,
      low,
      close,
      volume: 100000 + i * 3500,
    });
    price = close;
  }
  return out;
}

test('advanced indicators (MACD, Stoch, BB, Supertrend, ADX) compute consistent directional state', () => {
  const candles = makeBullishTrendCandles(45);
  const closes = candles.map((c) => c.close);

  const macd = computeMACD(closes);
  const stoch = computeStochastic(candles);
  const bb = computeBollingerBands(closes);
  const st = computeSupertrend(candles);
  const adx = computeADX(candles);

  assert.ok(macd.line > 0);
  assert.ok(stoch.k > 50);
  assert.ok(bb.upper > bb.middle && bb.middle > bb.lower);
  assert.equal(st.direction, 'UP');
  assert.ok(adx >= 15);
});

test('candlestick pattern detector recognizes bullish engulfing', () => {
  const candles: CandlePoint[] = [
    { time: '09:30', open: 100, high: 101, low: 99, close: 100.5, volume: 1000 },
    { time: '09:35', open: 102, high: 102.2, low: 99.8, close: 100.0, volume: 1200 },
    { time: '09:40', open: 99.9, high: 103.5, low: 99.7, close: 103.0, volume: 2200 },
  ];
  const patterns = detectCandlestickPatterns(candles);
  assert.ok(patterns.includes('Bullish Engulfing'));
});

test('decision engine outputs HOLD when market data is stale or limited', () => {
  const candles = makeBullishTrendCandles(35);
  const snap = analyzeTimeframeCandles('5m', candles, 'live');
  const emptyTf = analyzeTimeframeCandles('1m', [], 'unavailable');

  const bundle: MultiTimeframeBundle = {
    symbol: 'NVDA',
    name: 'NVIDIA Corp',
    exchange: 'NASDAQ',
    currency: 'USD',
    activeTimeframe: '5m',
    freshness: {
      source: 'snapshot',
      lastBarTime: '15:15',
      ageMinutes: 45,
      isFresh: false,
      note: 'Stale data',
    },
    timeframes: {
      '1m': emptyTf,
      '3m': emptyTf,
      '5m': snap,
      '10m': snap,
      '15m': snap,
      '30m': snap,
      '1h': snap,
      '4h': snap,
      '1d': snap,
      '1wk': snap,
    },
  };

  const decision = evaluateTradingDecision(bundle, {
    accountBalance: 25000,
    maxDailyLossPct: 3,
    weights: DEFAULT_STRATEGY_WEIGHTS,
  });

  assert.equal(decision.signal, 'HOLD');
  assert.ok(decision.blockedByRiskOrFreshness !== null);
});

test('decision engine emits BUY/Strong BUY on fresh aligned multi-timeframe uptrend', () => {
  const candles = makeBullishTrendCandles(45);
  const snap5m = analyzeTimeframeCandles('5m', candles, 'live');
  const snap15m = analyzeTimeframeCandles('15m', resampleCandles(candles, 2), 'resampled');
  const snap1h = analyzeTimeframeCandles('1h', candles, 'live');

  const tfs: Record<TimeframeId, typeof snap5m> = {
    '1m': snap5m,
    '3m': snap5m,
    '5m': snap5m,
    '10m': snap15m,
    '15m': snap15m,
    '30m': snap15m,
    '1h': snap1h,
    '4h': snap1h,
    '1d': snap1h,
    '1wk': snap1h,
  };

  const decision = evaluateTradingDecision(
    {
      symbol: 'TATACONSUM.NS',
      name: 'Tata Consumer Products',
      exchange: 'NSE',
      currency: 'INR',
      activeTimeframe: '5m',
      freshness: {
        source: 'live',
        lastBarTime: '15:15',
        ageMinutes: 1,
        isFresh: true,
        note: 'Live feed',
      },
      timeframes: tfs,
    },
    {
      accountBalance: 100000,
      maxDailyLossPct: 3,
      minRiskReward: 1.5,
    }
  );

  assert.ok(decision.signal === 'BUY' || decision.signal === 'Strong BUY');
  assert.ok(decision.stopLoss < decision.currentPrice);
  assert.ok(decision.target2 > decision.target1);
  assert.ok(decision.riskRewardRatio >= 1.5);
});

test('opportunity feed deduplicates repeated identical active signals and detects target hit', () => {
  const candles = makeBullishTrendCandles(45);
  const snap = analyzeTimeframeCandles('5m', candles, 'live');
  const tfs: Record<TimeframeId, typeof snap> = {
    '1m': snap,
    '3m': snap,
    '5m': snap,
    '10m': snap,
    '15m': snap,
    '30m': snap,
    '1h': snap,
    '4h': snap,
    '1d': snap,
    '1wk': snap,
  };

  const decision = evaluateTradingDecision(
    {
      symbol: 'NVDA',
      name: 'NVIDIA',
      exchange: 'NASDAQ',
      currency: 'USD',
      activeTimeframe: '5m',
      freshness: { source: 'live', lastBarTime: '15:15', ageMinutes: 0, isFresh: true, note: 'Live' },
      timeframes: tfs,
    },
    { accountBalance: 25000, maxDailyLossPct: 3 }
  );

  const first = evaluateOpportunityFeedUpdate(decision, '5m', [], 1_700_000_000_000);
  assert.ok(first.newAlert !== null);
  assert.equal(first.nextFeed.length, 1);

  const dup = evaluateOpportunityFeedUpdate(decision, '5m', first.nextFeed, 1_700_000_060_000);
  assert.equal(dup.newAlert, null);
  assert.equal(dup.nextFeed.length, 1);

  const hitDecision = { ...decision, currentPrice: first.nextFeed[0].target1 + 1 };
  const targetHit = evaluateOpportunityFeedUpdate(hitDecision, '5m', dup.nextFeed, 1_700_000_120_000);
  assert.equal(targetHit.newAlert?.eventType, 'TARGET_ACHIEVED');
  assert.equal(targetHit.nextFeed[0].status, 'CLOSED');
});

test('historical backtester evaluates signals across candle history without crashing', () => {
  const metrics = backtestDecisionEngine(SNAPSHOT_QUOTES[0].candles, 'NVDA', '15m');
  assert.equal(metrics.symbol, 'NVDA');
  assert.ok(metrics.barsTested >= 0);
});
