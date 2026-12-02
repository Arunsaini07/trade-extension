import { computeATR, computeEMA, computeRSI, computeVWAP } from './engine';
import type {
  CandlePoint,
  StrategySignalItem,
  TechnicalSnapshot,
  TimeframeId,
  TrendDirection,
} from './types';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function computeSMA(values: number[], period: number): number {
  if (values.length === 0) return 0;
  const slice = values.slice(-Math.min(period, values.length));
  return round2(slice.reduce((s, v) => s + v, 0) / slice.length);
}

export function computeEMASeries(values: number[], period: number): number[] {
  if (values.length === 0) return [];
  const k = 2 / (period + 1);
  const out: number[] = [values[0]];
  for (let i = 1; i < values.length; i++) {
    out.push(values[i] * k + out[i - 1] * (1 - k));
  }
  return out;
}

export function computeMACD(closes: number[]): {
  line: number;
  signal: number;
  hist: number;
  prevHist: number;
} {
  if (closes.length < 26) {
    const emaFast = computeEMA(closes, 9);
    const emaSlow = computeEMA(closes, 21);
    const line = round2(emaFast - emaSlow);
    return { line, signal: round2(line * 0.85), hist: round2(line * 0.15), prevHist: 0 };
  }
  const ema12 = computeEMASeries(closes, 12);
  const ema26 = computeEMASeries(closes, 26);
  const macdSeries = ema12.map((v, i) => v - ema26[i]);
  const signalSeries = computeEMASeries(macdSeries, 9);
  const lastIdx = macdSeries.length - 1;
  const line = round2(macdSeries[lastIdx]);
  const signal = round2(signalSeries[lastIdx]);
  const hist = round2(line - signal);
  const prevHist =
    lastIdx > 0 ? round2(macdSeries[lastIdx - 1] - signalSeries[lastIdx - 1]) : 0;
  return { line, signal, hist, prevHist };
}

export function computeStochastic(
  candles: CandlePoint[],
  kPeriod = 14,
  dPeriod = 3
): { k: number; d: number } {
  if (candles.length === 0) return { k: 50, d: 50 };
  const kSeries: number[] = [];
  for (let i = 0; i < candles.length; i++) {
    const start = Math.max(0, i - kPeriod + 1);
    const win = candles.slice(start, i + 1);
    const highest = Math.max(...win.map((c) => c.high));
    const lowest = Math.min(...win.map((c) => c.low));
    const denom = highest - lowest;
    kSeries.push(denom === 0 ? 50 : ((candles[i].close - lowest) / denom) * 100);
  }
  const k = round2(kSeries[kSeries.length - 1]);
  const dSlice = kSeries.slice(-Math.min(dPeriod, kSeries.length));
  const d = round2(dSlice.reduce((s, v) => s + v, 0) / dSlice.length);
  return { k, d };
}

export function computeBollingerBands(
  closes: number[],
  period = 20,
  mult = 2
): { upper: number; middle: number; lower: number } {
  if (closes.length === 0) return { upper: 0, middle: 0, lower: 0 };
  const slice = closes.slice(-Math.min(period, closes.length));
  const mean = slice.reduce((s, v) => s + v, 0) / slice.length;
  const variance =
    slice.reduce((s, v) => s + (v - mean) * (v - mean), 0) / slice.length;
  const sd = Math.sqrt(variance);
  return {
    upper: round2(mean + mult * sd),
    middle: round2(mean),
    lower: round2(mean - mult * sd),
  };
}

export function computeSupertrend(
  candles: CandlePoint[],
  period = 10,
  multiplier = 3
): { direction: 'UP' | 'DOWN'; level: number } {
  if (candles.length < 3) {
    const last = candles[candles.length - 1];
    return { direction: 'UP', level: last ? round2(last.low) : 0 };
  }
  const atr = Math.max(computeATR(candles, period), candles[candles.length - 1].close * 0.004);
  let upperBand = 0;
  let lowerBand = 0;
  let dir: 'UP' | 'DOWN' = 'UP';

  for (let i = 1; i < candles.length; i++) {
    const c = candles[i];
    const hl2 = (c.high + c.low) / 2;
    const basicUpper = hl2 + multiplier * atr;
    const basicLower = hl2 - multiplier * atr;

    if (i === 1) {
      upperBand = basicUpper;
      lowerBand = basicLower;
      dir = c.close >= hl2 ? 'UP' : 'DOWN';
      continue;
    }

    const prevClose = candles[i - 1].close;
    upperBand =
      basicUpper < upperBand || prevClose > upperBand ? basicUpper : upperBand;
    lowerBand =
      basicLower > lowerBand || prevClose < lowerBand ? basicLower : lowerBand;

    if (dir === 'UP' && c.close < lowerBand) {
      dir = 'DOWN';
    } else if (dir === 'DOWN' && c.close > upperBand) {
      dir = 'UP';
    }
  }

  return {
    direction: dir,
    level: round2(dir === 'UP' ? lowerBand : upperBand),
  };
}

export function computeADX(candles: CandlePoint[], period = 14): number {
  if (candles.length < 4) return 18;
  const lookback = Math.min(period, candles.length - 1);
  let plusDM = 0;
  let minusDM = 0;
  let trSum = 0;

  for (let i = candles.length - lookback; i < candles.length; i++) {
    const curr = candles[i];
    const prev = candles[i - 1];
    const upMove = curr.high - prev.high;
    const downMove = prev.low - curr.low;
    if (upMove > downMove && upMove > 0) plusDM += upMove;
    if (downMove > upMove && downMove > 0) minusDM += downMove;
    trSum += Math.max(
      curr.high - curr.low,
      Math.abs(curr.high - prev.close),
      Math.abs(curr.low - prev.close)
    );
  }

  if (trSum === 0) return 15;
  const plusDI = (plusDM / trSum) * 100;
  const minusDI = (minusDM / trSum) * 100;
  const diSum = plusDI + minusDI;
  if (diSum === 0) return 15;
  return round2(Math.min(75, Math.max(8, (Math.abs(plusDI - minusDI) / diSum) * 100)));
}

export function detectCandlestickPatterns(candles: CandlePoint[]): string[] {
  if (candles.length < 3) return [];
  const patterns: string[] = [];
  const curr = candles[candles.length - 1];
  const prev = candles[candles.length - 2];

  const currBody = Math.abs(curr.close - curr.open);
  const prevBody = Math.abs(prev.close - prev.open);
  const currRange = Math.max(0.0001, curr.high - curr.low);
  const upperWick = curr.high - Math.max(curr.open, curr.close);
  const lowerWick = Math.min(curr.open, curr.close) - curr.low;

  // Bullish Engulfing
  if (
    prev.close < prev.open &&
    curr.close > curr.open &&
    curr.open <= prev.close &&
    curr.close >= prev.open &&
    currBody > prevBody * 1.05
  ) {
    patterns.push('Bullish Engulfing');
  }

  // Bearish Engulfing
  if (
    prev.close > prev.open &&
    curr.close < curr.open &&
    curr.open >= prev.close &&
    curr.close <= prev.open &&
    currBody > prevBody * 1.05
  ) {
    patterns.push('Bearish Engulfing');
  }

  // Bullish Pin Bar (long lower wick >= 2x body)
  if (lowerWick >= currBody * 2 && lowerWick >= currRange * 0.55) {
    patterns.push('Bullish Pin Bar');
  }

  // Bearish Pin Bar (long upper wick >= 2x body)
  if (upperWick >= currBody * 2 && upperWick >= currRange * 0.55) {
    patterns.push('Bearish Pin Bar');
  }

  // Inside Bar
  if (curr.high < prev.high && curr.low > prev.low) {
    patterns.push('Inside Bar');
  }

  return patterns;
}

export function detectAdvancedConcepts(candles: CandlePoint[]): {
  structure: TechnicalSnapshot['marketStructure'];
  concepts: string[];
  support: number;
  resistance: number;
} {
  if (candles.length < 6) {
    const last = candles[candles.length - 1];
    return {
      structure: 'Consolidation',
      concepts: [],
      support: last ? round2(last.low) : 0,
      resistance: last ? round2(last.high) : 0,
    };
  }

  const recent = candles.slice(-20);
  const half = Math.floor(recent.length / 2);
  const firstHalf = recent.slice(0, half);
  const secondHalf = recent.slice(half);

  const high1 = Math.max(...firstHalf.map((c) => c.high));
  const low1 = Math.min(...firstHalf.map((c) => c.low));
  const high2 = Math.max(...secondHalf.map((c) => c.high));
  const low2 = Math.min(...secondHalf.map((c) => c.low));

  let structure: TechnicalSnapshot['marketStructure'] = 'Consolidation';
  if (high2 > high1 && low2 > low1) structure = 'HH/HL Uptrend';
  else if (high2 < high1 && low2 < low1) structure = 'LH/LL Downtrend';

  const concepts: string[] = [];
  const last = recent[recent.length - 1];
  const prev = recent[recent.length - 2];

  // Fair Value Gap (3-bar imbalance)
  if (recent.length >= 3) {
    const b1 = recent[recent.length - 3];
    const b3 = recent[recent.length - 1];
    if (b3.low > b1.high) concepts.push(`Bullish FVG (${round2(b1.high)}–${round2(b3.low)})`);
    else if (b3.high < b1.low) concepts.push(`Bearish FVG (${round2(b3.high)}–${round2(b1.low)})`);
  }

  // Liquidity Sweep (wick pierces prior swing low/high then closes back inside)
  const priorLow = Math.min(...recent.slice(0, -1).map((c) => c.low));
  const priorHigh = Math.max(...recent.slice(0, -1).map((c) => c.high));
  if (last.low < priorLow && last.close > priorLow) {
    concepts.push('Bullish Liquidity Sweep');
  } else if (last.high > priorHigh && last.close < priorHigh) {
    concepts.push('Bearish Liquidity Sweep');
  }

  // 20-bar Breakout / MA20 Reclaim (from day-trader-skill scanner)
  const priorCloses = recent.slice(0, -1).map((c) => c.close);
  if (last.close > Math.max(...priorCloses)) {
    concepts.push('20-Bar Breakout');
  } else if (last.close < Math.min(...priorCloses)) {
    concepts.push('20-Bar Breakdown');
  }

  // Order Block (last opposing candle prior to strong displacement)
  const bodyRatio = Math.abs(last.close - last.open) / Math.max(0.01, last.high - last.low);
  if (bodyRatio > 0.65 && last.close > last.open && prev.close < prev.open) {
    concepts.push(`Bullish Order Block @ ${round2(prev.low)}`);
  } else if (bodyRatio > 0.65 && last.close < last.open && prev.close > prev.open) {
    concepts.push(`Bearish Order Block @ ${round2(prev.high)}`);
  }

  return {
    structure,
    concepts,
    support: round2(Math.min(low1, low2)),
    resistance: round2(Math.max(high1, high2)),
  };
}

export function resampleCandles(candles: CandlePoint[], factor: number): CandlePoint[] {
  if (factor <= 1) return candles;
  const out: CandlePoint[] = [];
  for (let i = 0; i + factor <= candles.length; i += factor) {
    const chunk = candles.slice(i, i + factor);
    out.push({
      time: chunk[chunk.length - 1].time,
      timestamp: chunk[chunk.length - 1].timestamp,
      open: chunk[0].open,
      high: Math.max(...chunk.map((c) => c.high)),
      low: Math.min(...chunk.map((c) => c.low)),
      close: chunk[chunk.length - 1].close,
      volume: chunk.reduce((s, c) => s + c.volume, 0),
    });
  }
  return out;
}

export function analyzeTimeframeCandles(
  timeframe: TimeframeId,
  candles: CandlePoint[],
  source: TechnicalSnapshot['source']
): TechnicalSnapshot {
  if (candles.length < 5) {
    return {
      timeframe,
      available: false,
      barCount: candles.length,
      source: 'unavailable',
      price: 0,
      ema9: 0,
      ema20: 0,
      ema50: 0,
      sma50: 0,
      sma200: 0,
      rsi14: 50,
      macdLine: 0,
      macdSignal: 0,
      macdHist: 0,
      stochK: 50,
      stochD: 50,
      supertrendDir: 'UP',
      supertrendLevel: 0,
      adx14: 0,
      bbUpper: 0,
      bbMiddle: 0,
      bbLower: 0,
      atr14: 0,
      vwap: 0,
      relVolume: 1,
      support: 0,
      resistance: 0,
      pivotPoint: 0,
      pivotR1: 0,
      pivotS1: 0,
      fib382: 0,
      fib500: 0,
      fib618: 0,
      marketStructure: 'Consolidation',
      candlestickPatterns: [],
      advancedConcepts: [],
      trend: 'Neutral',
      signal: 'HOLD',
      confirmation: 'Insufficient bars',
      score: 0,
    };
  }

  const closes = candles.map((c) => c.close);
  const price = round2(closes[closes.length - 1]);
  const ema9 = computeEMA(closes, 9);
  const ema20 = computeEMA(closes, 20);
  const ema50 = computeEMA(closes, 50);
  const sma50 = computeSMA(closes, 50);
  const sma200 = computeSMA(closes, 200);
  const rsi14 = computeRSI(closes, 14);
  const macd = computeMACD(closes);
  const stoch = computeStochastic(candles, 14, 3);
  const supertrend = computeSupertrend(candles, 10, 3);
  const adx14 = computeADX(candles, 14);
  const bb = computeBollingerBands(closes, 20, 2);
  const atr14 = computeATR(candles, 14);
  const vwap = computeVWAP(candles);

  const nonZeroVolCandles = candles.filter((c) => c.volume > 0);
  const avgVol =
    nonZeroVolCandles.length > 0
      ? nonZeroVolCandles.slice(-20).reduce((s, c) => s + c.volume, 0) /
        Math.min(20, nonZeroVolCandles.length)
      : 1;
  const latestVolBar = [...candles].reverse().find((c) => c.volume > 0);
  const lastVol = latestVolBar ? latestVolBar.volume : 1;
  const relVolume = round2(lastVol / Math.max(1, avgVol));

  const patterns = detectCandlestickPatterns(candles);
  const adv = detectAdvancedConcepts(candles);

  const prev = candles[candles.length - 2];
  const pivotPoint = round2((prev.high + prev.low + prev.close) / 3);
  const pivotR1 = round2(2 * pivotPoint - prev.low);
  const pivotS1 = round2(2 * pivotPoint - prev.high);

  const swingRange = Math.max(0.01, adv.resistance - adv.support);
  const fib382 = round2(adv.resistance - swingRange * 0.382);
  const fib500 = round2(adv.resistance - swingRange * 0.5);
  const fib618 = round2(adv.resistance - swingRange * 0.618);

  // Orthogonal composite score for this timeframe (-100 to +100)
  let tfScore = 0;
  if (ema9 > ema20) tfScore += 20;
  else if (ema9 < ema20) tfScore -= 20;

  if (ema20 > ema50) tfScore += 15;
  else if (ema20 < ema50) tfScore -= 15;

  if (supertrend.direction === 'UP') tfScore += 20;
  else tfScore -= 20;

  if (price > vwap) tfScore += 15;
  else if (price < vwap) tfScore -= 15;

  if (macd.hist > 0 && rsi14 >= 45 && rsi14 <= 72) tfScore += 15;
  else if (macd.hist < 0 && rsi14 <= 55 && rsi14 >= 28) tfScore -= 15;

  if (adv.structure === 'HH/HL Uptrend') tfScore += 15;
  else if (adv.structure === 'LH/LL Downtrend') tfScore -= 15;

  tfScore = Math.max(-100, Math.min(100, tfScore));

  const trend: TrendDirection =
    tfScore >= 20 ? 'Bullish' : tfScore <= -20 ? 'Bearish' : 'Neutral';
  const signal: TechnicalSnapshot['signal'] =
    tfScore >= 35 ? 'BUY' : tfScore <= -35 ? 'SELL' : 'HOLD';

  const confirmation =
    signal === 'BUY'
      ? `Confirmed (${adx14 >= 20 ? 'Trending' : 'Developing'} · ADX ${adx14.toFixed(0)})`
      : signal === 'SELL'
        ? `Bearish Confirmed (ADX ${adx14.toFixed(0)})`
        : 'Mixed / Wait';

  return {
    timeframe,
    available: true,
    barCount: candles.length,
    source,
    price,
    ema9,
    ema20,
    ema50,
    sma50,
    sma200,
    rsi14,
    macdLine: macd.line,
    macdSignal: macd.signal,
    macdHist: macd.hist,
    stochK: stoch.k,
    stochD: stoch.d,
    supertrendDir: supertrend.direction,
    supertrendLevel: supertrend.level,
    adx14,
    bbUpper: bb.upper,
    bbMiddle: bb.middle,
    bbLower: bb.lower,
    atr14,
    vwap,
    relVolume,
    support: adv.support,
    resistance: adv.resistance,
    pivotPoint,
    pivotR1,
    pivotS1,
    fib382,
    fib500,
    fib618,
    marketStructure: adv.structure,
    candlestickPatterns: patterns,
    advancedConcepts: adv.concepts,
    trend,
    signal,
    confirmation,
    score: tfScore,
  };
}

export function evaluateModularStrategies(
  snap: TechnicalSnapshot,
  enabledMap: Record<string, boolean> = {}
): StrategySignalItem[] {
  const isOn = (id: string) => enabledMap[id] !== false;
  const nearSupport =
    snap.support > 0 && Math.abs(snap.price - snap.support) / snap.price <= 0.012;
  const nearResistance =
    snap.resistance > 0 && Math.abs(snap.resistance - snap.price) / snap.price <= 0.012;

  const items: StrategySignalItem[] = [
    {
      id: 'ema_9_20',
      name: 'EMA 9 / EMA 20 Crossover',
      category: 'Trend Following',
      direction: snap.ema9 > snap.ema20 ? 'BULLISH' : snap.ema9 < snap.ema20 ? 'BEARISH' : 'NEUTRAL',
      score: snap.ema9 > snap.ema20 ? 75 : snap.ema9 < snap.ema20 ? -75 : 0,
      detail: `EMA9 ${snap.ema9.toFixed(2)} vs EMA20 ${snap.ema20.toFixed(2)}`,
      enabled: isOn('ema_9_20'),
    },
    {
      id: 'ema_20_50',
      name: 'EMA 20 / EMA 50 & SMA 50/200 Regime',
      category: 'Trend Following',
      direction:
        snap.ema20 > snap.ema50 && snap.sma50 >= snap.sma200
          ? 'BULLISH'
          : snap.ema20 < snap.ema50
            ? 'BEARISH'
            : 'NEUTRAL',
      score: snap.ema20 > snap.ema50 ? 70 : snap.ema20 < snap.ema50 ? -70 : 0,
      detail: `EMA20 ${snap.ema20.toFixed(2)} / EMA50 ${snap.ema50.toFixed(2)} · SMA200 ${snap.sma200.toFixed(2)}`,
      enabled: isOn('ema_20_50'),
    },
    {
      id: 'supertrend_adx',
      name: 'Supertrend (10,3) + ADX Trend Strength',
      category: 'Trend Following',
      direction:
        snap.adx14 < 15
          ? 'NEUTRAL'
          : snap.supertrendDir === 'UP'
            ? 'BULLISH'
            : 'BEARISH',
      score:
        snap.adx14 < 15
          ? 0
          : snap.supertrendDir === 'UP'
            ? Math.min(90, 55 + Math.round(snap.adx14))
            : -Math.min(90, 55 + Math.round(snap.adx14)),
      detail: `Supertrend ${snap.supertrendDir} @ ${snap.supertrendLevel.toFixed(2)} · ADX ${snap.adx14.toFixed(1)}`,
      enabled: isOn('supertrend_adx'),
    },
    {
      id: 'rsi_momentum',
      name: 'Wilder RSI(14) & Oversold Bounce',
      category: 'Momentum',
      direction:
        snap.rsi14 >= 50 && snap.rsi14 <= 68
          ? 'BULLISH'
          : snap.rsi14 <= 32
            ? 'BULLISH'
            : snap.rsi14 >= 75
              ? 'BEARISH'
              : snap.rsi14 < 45
                ? 'BEARISH'
                : 'NEUTRAL',
      score:
        snap.rsi14 >= 50 && snap.rsi14 <= 68
          ? 65
          : snap.rsi14 <= 32
            ? 55
            : snap.rsi14 >= 75
              ? -60
              : snap.rsi14 < 45
                ? -55
                : 0,
      detail: `RSI(14) at ${snap.rsi14.toFixed(1)}`,
      enabled: isOn('rsi_momentum'),
    },
    {
      id: 'macd_stoch',
      name: 'MACD (12,26,9) + Stochastic (14,3)',
      category: 'Momentum',
      direction:
        snap.macdHist > 0 && snap.stochK >= snap.stochD
          ? 'BULLISH'
          : snap.macdHist < 0 && snap.stochK < snap.stochD
            ? 'BEARISH'
            : 'NEUTRAL',
      score:
        snap.macdHist > 0 && snap.stochK >= snap.stochD
          ? 70
          : snap.macdHist < 0 && snap.stochK < snap.stochD
            ? -70
            : 0,
      detail: `MACD Hist ${snap.macdHist >= 0 ? '+' : ''}${snap.macdHist.toFixed(2)} · Stoch %K ${snap.stochK.toFixed(0)}`,
      enabled: isOn('macd_stoch'),
    },
    {
      id: 'market_structure',
      name: 'Market Structure & Support/Resistance',
      category: 'Price Action',
      ...(() => {
        let structScore = 0;
        let label = `${snap.marketStructure}`;
        if (snap.marketStructure === 'HH/HL Uptrend') {
          structScore = nearResistance ? 45 : 75;
          if (nearResistance) label = 'HH/HL Uptrend (near Resistance)';
        } else if (snap.marketStructure === 'LH/LL Downtrend') {
          structScore = nearSupport ? -45 : -75;
          if (nearSupport) label = 'LH/LL Downtrend (near Support)';
        } else if (nearSupport) {
          structScore = 45;
          label = 'Consolidation near Support';
        } else if (nearResistance) {
          structScore = -45;
          label = 'Consolidation near Resistance';
        }
        return {
          direction: structScore > 0 ? ('BULLISH' as const) : structScore < 0 ? ('BEARISH' as const) : ('NEUTRAL' as const),
          score: structScore,
          detail: `${label} · S ${snap.support.toFixed(2)} / R ${snap.resistance.toFixed(2)}`,
        };
      })(),
      enabled: isOn('market_structure'),
    },
    {
      id: 'candlestick_pa',
      name: 'Candlestick Patterns & Breakout/Retest',
      category: 'Price Action',
      direction:
        snap.candlestickPatterns.some((p) => p.includes('Bullish')) ||
        snap.advancedConcepts.some((c) => c.includes('20-Bar Breakout') || c.includes('Bullish'))
          ? 'BULLISH'
          : snap.candlestickPatterns.some((p) => p.includes('Bearish')) ||
              snap.advancedConcepts.some((c) => c.includes('20-Bar Breakdown') || c.includes('Bearish'))
            ? 'BEARISH'
            : 'NEUTRAL',
      score:
        snap.candlestickPatterns.some((p) => p.includes('Bullish')) ||
        snap.advancedConcepts.some((c) => c.includes('20-Bar Breakout'))
          ? 70
          : snap.candlestickPatterns.some((p) => p.includes('Bearish')) ||
              snap.advancedConcepts.some((c) => c.includes('20-Bar Breakdown'))
            ? -70
            : 0,
      detail:
        [...snap.candlestickPatterns, ...snap.advancedConcepts].slice(0, 2).join(' · ') ||
        'No active reversal or breakout bar',
      enabled: isOn('candlestick_pa'),
    },
    {
      id: 'vwap_volume',
      name: 'VWAP + Relative Volume Breakout',
      category: 'Volume Analysis',
      direction:
        snap.price > snap.vwap && snap.relVolume >= 1.15
          ? 'BULLISH'
          : snap.price < snap.vwap && snap.relVolume >= 1.15
            ? 'BEARISH'
            : 'NEUTRAL',
      score:
        snap.price > snap.vwap
          ? snap.relVolume >= 1.25
            ? 85
            : 45
          : snap.price < snap.vwap
            ? snap.relVolume >= 1.25
              ? -85
              : -45
            : 0,
      detail: `Price ${snap.price >= snap.vwap ? '>' : '<'} VWAP (${snap.vwap.toFixed(2)}) · RelVol ${snap.relVolume.toFixed(2)}x`,
      enabled: isOn('vwap_volume'),
    },
    {
      id: 'bb_fib',
      name: 'Bollinger Bands, Pivots & Fibonacci (0.618)',
      category: 'Advanced Concepts',
      direction:
        snap.price <= snap.bbLower || snap.price >= snap.pivotPoint && snap.price > snap.fib618
          ? 'BULLISH'
          : snap.price >= snap.bbUpper
            ? 'BEARISH'
            : 'NEUTRAL',
      score:
        snap.price <= snap.bbLower
          ? 55
          : snap.price >= snap.bbUpper
            ? -55
            : snap.price > snap.pivotPoint
              ? 35
              : -35,
      detail: `BB [${snap.bbLower.toFixed(2)}–${snap.bbUpper.toFixed(2)}] · Pivot ${snap.pivotPoint.toFixed(2)} · Fib61.8 ${snap.fib618.toFixed(2)}`,
      enabled: isOn('bb_fib'),
    },
  ];

  return items;
}
