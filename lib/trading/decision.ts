import { assessRiskGuardrails, buildExitPlan } from './engine';
import { analyzeTimeframeCandles, evaluateModularStrategies } from './strategies';
import type {
  BacktestMetrics,
  CandlePoint,
  MultiTimeframeBundle,
  PillarScore,
  SignalAction,
  StrategyWeights,
  TimeframeId,
  TradingDecision,
  TradingStyle,
} from './types';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export const DEFAULT_STRATEGY_WEIGHTS: StrategyWeights = {
  trend: 25,
  priceAction: 20,
  momentum: 20,
  volume: 15,
  multiTimeframe: 20,
};

const STYLE_TIMEFRAMES: Record<TradingStyle, TimeframeId[]> = {
  Scalping: ['1m', '3m', '5m', '15m'],
  Intraday: ['5m', '15m', '30m', '1h', '1d'],
  Momentum: ['5m', '15m', '1h', '4h', '1d'],
  Swing: ['1h', '4h', '1d', '1wk'],
};

export interface DecisionEngineOptions {
  weights?: StrategyWeights;
  enabledStrategies?: Record<string, boolean>;
  tradingStyle?: TradingStyle;
  accountBalance: number;
  maxDailyLossPct: number;
  realizedDailyPnl?: number;
  tradesPlacedToday?: number;
  maxTradesPerDay?: number;
  minRiskReward?: number;
  nowIso?: string;
}

export function evaluateTradingDecision(
  bundle: MultiTimeframeBundle,
  options: DecisionEngineOptions
): TradingDecision {
  const weights = options.weights ?? DEFAULT_STRATEGY_WEIGHTS;
  const totalWeight =
    Math.max(
      1,
      weights.trend +
        weights.priceAction +
        weights.momentum +
        weights.volume +
        weights.multiTimeframe
    );

  const activeSnap =
    bundle.timeframes[bundle.activeTimeframe]?.available
      ? bundle.timeframes[bundle.activeTimeframe]
      : Object.values(bundle.timeframes).find((t) => t.available) ??
        bundle.timeframes[bundle.activeTimeframe];

  const tradingStyle = options.tradingStyle ?? 'Intraday';
  const focusTfs = STYLE_TIMEFRAMES[tradingStyle];
  const availableTfs = (Object.keys(bundle.timeframes) as TimeframeId[]).filter(
    (tf) => bundle.timeframes[tf]?.available
  );

  const signals = evaluateModularStrategies(activeSnap, options.enabledStrategies);
  const activeSignals = signals.filter((s) => s.enabled);

  const avgCat = (cats: string[]) => {
    const matched = activeSignals.filter((s) => cats.includes(s.category));
    if (matched.length === 0) return 0;
    return matched.reduce((sum, s) => sum + s.score, 0) / matched.length;
  };

  const trendRaw = avgCat(['Trend Following']);
  const priceActionRaw = avgCat(['Price Action', 'Advanced Concepts']);
  const momentumRaw = avgCat(['Momentum']);
  const volumeRaw = avgCat(['Volume Analysis']);

  // Multi-timeframe confirmation across available higher/style timeframes
  const mtfPool = availableTfs.filter((tf) => focusTfs.includes(tf));
  const effectiveMtf = mtfPool.length > 0 ? mtfPool : availableTfs;
  const mtfRaw =
    effectiveMtf.length > 0
      ? effectiveMtf.reduce((sum, tf) => sum + bundle.timeframes[tf].score, 0) /
        effectiveMtf.length
      : 0;

  const norm = (w: number) => (w / totalWeight) * 100;
  const pillars: PillarScore[] = [
    {
      pillar: 'Trend Analysis',
      weightPct: round2(norm(weights.trend)),
      rawScore: round2(trendRaw),
      weightedContribution: round2((trendRaw * norm(weights.trend)) / 100),
      summary: `EMA/SMA & Supertrend (${activeSnap.supertrendDir}), ADX ${activeSnap.adx14.toFixed(1)}`,
    },
    {
      pillar: 'Price Action',
      weightPct: round2(norm(weights.priceAction)),
      rawScore: round2(priceActionRaw),
      weightedContribution: round2((priceActionRaw * norm(weights.priceAction)) / 100),
      summary: `${activeSnap.marketStructure} · S ${activeSnap.support.toFixed(2)} / R ${activeSnap.resistance.toFixed(2)}`,
    },
    {
      pillar: 'Momentum',
      weightPct: round2(norm(weights.momentum)),
      rawScore: round2(momentumRaw),
      weightedContribution: round2((momentumRaw * norm(weights.momentum)) / 100),
      summary: `RSI ${activeSnap.rsi14.toFixed(1)} · MACD Hist ${activeSnap.macdHist >= 0 ? '+' : ''}${activeSnap.macdHist.toFixed(2)}`,
    },
    {
      pillar: 'Volume Confirmation',
      weightPct: round2(norm(weights.volume)),
      rawScore: round2(volumeRaw),
      weightedContribution: round2((volumeRaw * norm(weights.volume)) / 100),
      summary: `VWAP ${activeSnap.vwap.toFixed(2)} · RelVol ${activeSnap.relVolume.toFixed(2)}x`,
    },
    {
      pillar: 'Multi-Timeframe',
      weightPct: round2(norm(weights.multiTimeframe)),
      rawScore: round2(mtfRaw),
      weightedContribution: round2((mtfRaw * norm(weights.multiTimeframe)) / 100),
      summary: `${effectiveMtf.length} ${tradingStyle.toLowerCase()} TFs (${availableTfs.length} total)`,
    },
  ];

  const compositeScore = pillars.reduce((sum, p) => sum + p.weightedContribution, 0);

  let rawAction: SignalAction = 'HOLD';
  if (compositeScore >= 45) rawAction = 'Strong BUY';
  else if (compositeScore >= 20) rawAction = 'BUY';
  else if (compositeScore <= -45) rawAction = 'Strong SELL';
  else if (compositeScore <= -20) rawAction = 'SELL';

  const side: 'BUY' | 'SELL' = rawAction.includes('SELL') ? 'SELL' : 'BUY';
  const exit = buildExitPlan(activeSnap.price, activeSnap.atr14, side, bundle.symbol);

  // Structure-aware stop & invalidation refinement
  const atrPad = Math.max(activeSnap.atr14 * 0.35, activeSnap.price * 0.002);
  const stopLoss =
    side === 'BUY'
      ? round2(Math.max(0.01, Math.min(exit.stopLoss, activeSnap.price - activeSnap.atr14 * 1.15)))
      : round2(Math.max(exit.stopLoss, activeSnap.price + activeSnap.atr14 * 1.15));

  const riskPerShare = Math.max(0.01, Math.abs(activeSnap.price - stopLoss));
  const riskPctOfPrice = (riskPerShare / Math.max(0.01, activeSnap.price)) * 100;

  const target1 =
    side === 'BUY'
      ? round2(activeSnap.price + riskPerShare * 1.5)
      : round2(Math.max(0.01, activeSnap.price - riskPerShare * 1.5));
  const target2 =
    side === 'BUY'
      ? round2(activeSnap.price + riskPerShare * 2.25)
      : round2(Math.max(0.01, activeSnap.price - riskPerShare * 2.25));
  const target3 =
    side === 'BUY'
      ? round2(activeSnap.price + riskPerShare * 3.0)
      : round2(Math.max(0.01, activeSnap.price - riskPerShare * 3.0));

  const invalidationLevel =
    side === 'BUY'
      ? round2(Math.max(0.01, Math.min(stopLoss, activeSnap.support || stopLoss) - atrPad * 0.25))
      : round2(Math.max(stopLoss, activeSnap.resistance || stopLoss) + atrPad * 0.25);

  const rrRatio = round2(Math.abs(target2 - activeSnap.price) / riskPerShare);

  const supporting = activeSignals.filter((s) =>
    side === 'BUY' ? s.direction === 'BULLISH' : s.direction === 'BEARISH'
  );
  const opposing = activeSignals.filter((s) =>
    side === 'BUY' ? s.direction === 'BEARISH' : s.direction === 'BULLISH'
  );
  const neutral = activeSignals.filter((s) => s.direction === 'NEUTRAL');

  const strategyAgreementPct =
    activeSignals.length > 0
      ? Math.round((supporting.length / activeSignals.length) * 100)
      : 0;

  // Risk & Data Freshness Gatekeeper (never emit BUY/SELL if stale, limited, or risky)
  let blockedReason: string | null = null;
  if (!activeSnap.available || bundle.freshness.source === 'limited') {
    blockedReason = 'Insufficient live market bars — defaulting to HOLD until reliable bars load.';
  } else if (!bundle.freshness.isFresh) {
    blockedReason = `Market data is ${bundle.freshness.ageMinutes}m old or snapshot-only — live BUY/SELL alerts paused.`;
  } else if (riskPctOfPrice < 0.05) {
    blockedReason = 'Stop distance under 0.05% spread noise threshold — setup skipped.';
  } else if (rrRatio < (options.minRiskReward ?? 1.5)) {
    blockedReason = `Risk-to-reward (1:${rrRatio.toFixed(2)}) below minimum 1:${(options.minRiskReward ?? 1.5).toFixed(2)} requirement.`;
  } else {
    const riskCheck = assessRiskGuardrails({
      accountBalance: options.accountBalance,
      maxDailyLossPct: options.maxDailyLossPct,
      realizedDailyPnl: options.realizedDailyPnl ?? 0,
      openPositionRiskDollars: 0,
      proposedTradeRiskDollars: options.accountBalance * 0.01,
      tradesPlacedToday: options.tradesPlacedToday ?? 0,
      maxTradesPerDay: options.maxTradesPerDay ?? 5,
      proposedRiskReward: rrRatio,
      minRiskReward: options.minRiskReward ?? 1.5,
    });
    if (riskCheck.status === 'LOCKED') {
      blockedReason = riskCheck.reason;
    }
  }

  // Higher timeframe contradiction check (1h / 1d vs intraday)
  const htf = bundle.timeframes['1h']?.available
    ? bundle.timeframes['1h']
    : bundle.timeframes['1d'];
  const htfContradicts =
    htf?.available &&
    ((side === 'BUY' && htf.trend === 'Bearish') ||
      (side === 'SELL' && htf.trend === 'Bullish'));

  if (htfContradicts && Math.abs(compositeScore) < 48 && !blockedReason) {
    blockedReason = `Higher timeframe (${htf.timeframe} ${htf.trend}) contradicts intraday direction — holding for alignment.`;
  }

  const finalSignal: SignalAction = blockedReason ? 'HOLD' : rawAction;
  const confidenceScore = Math.min(
    96,
    Math.max(
      12,
      Math.round(Math.abs(compositeScore) * 0.7 + strategyAgreementPct * 0.3)
    )
  );

  const entryLow = round2(activeSnap.price - atrPad * 0.5);
  const entryHigh = round2(activeSnap.price + atrPad * 0.5);

  const reasons: string[] = [];
  for (const s of supporting.slice(0, 4)) {
    reasons.push(`${s.name}: ${s.detail}`);
  }
  if (effectiveMtf.length > 1) {
    const alignedCount = effectiveMtf.filter((tf) =>
      side === 'BUY'
        ? bundle.timeframes[tf].trend === 'Bullish'
        : bundle.timeframes[tf].trend === 'Bearish'
    ).length;
    reasons.push(
      `Multi-timeframe confirmation: ${alignedCount}/${effectiveMtf.length} timeframes align ${side === 'BUY' ? 'bullish' : 'bearish'}`
    );
  }
  if (blockedReason) {
    reasons.unshift(`Hold Guardrail: ${blockedReason}`);
  }

  const trendStrengthLabel =
    activeSnap.adx14 >= 30
      ? `Strong Trend (ADX ${activeSnap.adx14.toFixed(0)})`
      : activeSnap.adx14 >= 20
        ? `Moderate Trend (ADX ${activeSnap.adx14.toFixed(0)})`
        : `Choppy / Range (ADX ${activeSnap.adx14.toFixed(0)})`;

  return {
    stockName: bundle.name,
    symbol: bundle.symbol,
    currentPrice: activeSnap.price,
    currency: bundle.currency,
    signal: finalSignal,
    entryZoneLow: entryLow,
    entryZoneHigh: entryHigh,
    stopLoss,
    target1,
    target2,
    target3,
    riskRewardRatio: rrRatio,
    invalidationLevel,
    confidenceScore,
    trendStrengthLabel,
    strategyAgreementPct,
    supportingStrategies: supporting,
    opposingSignals: opposing,
    neutralSignals: neutral,
    pillars,
    reasons,
    blockedByRiskOrFreshness: blockedReason,
    timestamp: options.nowIso ?? new Date().toISOString(),
    analyzedTimeframes: availableTfs,
    tradingStyle,
  };
}

export function backtestDecisionEngine(
  candles: CandlePoint[],
  symbol: string,
  timeframe: TimeframeId,
  weights: StrategyWeights = DEFAULT_STRATEGY_WEIGHTS
): BacktestMetrics {
  const minLookback = 20;
  const forwardHorizon = 6;
  if (candles.length < minLookback + forwardHorizon + 2) {
    return {
      symbol,
      timeframe,
      barsTested: candles.length,
      totalSignals: 0,
      buySignals: 0,
      sellSignals: 0,
      winRatePct: 0,
      falsePositivePct: 0,
      avgReturnR: 0,
      profitFactor: 0,
      maxDrawdownPct: 0,
    };
  }

  let buySignals = 0;
  let sellSignals = 0;
  let wins = 0;
  let grossWinR = 0;
  let grossLossR = 0;
  let equity = 100;
  let peak = 100;
  let maxDd = 0;

  const stepSize = 2;
  for (let i = minLookback; i < candles.length - forwardHorizon; i += stepSize) {
    const window = candles.slice(0, i + 1);
    const snap = analyzeTimeframeCandles(timeframe, window, 'live');
    const strategies = evaluateModularStrategies(snap);
    const avg = (cats: string[]) => {
      const m = strategies.filter((s) => cats.includes(s.category));
      return m.length ? m.reduce((a, b) => a + b.score, 0) / m.length : 0;
    };
    const totalW =
      Math.max(1, weights.trend + weights.priceAction + weights.momentum + weights.volume);
    const score =
      (avg(['Trend Following']) * weights.trend +
        avg(['Price Action', 'Advanced Concepts']) * weights.priceAction +
        avg(['Momentum']) * weights.momentum +
        avg(['Volume Analysis']) * weights.volume) /
      totalW;

    if (score < 22 && score > -22) continue;

    const side = score >= 22 ? 'BUY' : 'SELL';
    if (side === 'BUY') buySignals++;
    else sellSignals++;

    const entry = snap.price;
    const stopDist = Math.max(snap.atr14 * 1.25, entry * 0.005);
    const stop = side === 'BUY' ? entry - stopDist : entry + stopDist;
    const target = side === 'BUY' ? entry + stopDist * 2 : entry - stopDist * 2;

    let outcomeR = 0;
    for (let f = i + 1; f <= i + forwardHorizon; f++) {
      const bar = candles[f];
      if (side === 'BUY') {
        if (bar.low <= stop) {
          outcomeR = -1;
          break;
        }
        if (bar.high >= target) {
          outcomeR = 2;
          break;
        }
      } else {
        if (bar.high >= stop) {
          outcomeR = -1;
          break;
        }
        if (bar.low <= target) {
          outcomeR = 2;
          break;
        }
      }
      if (f === i + forwardHorizon) {
        const diff = side === 'BUY' ? bar.close - entry : entry - bar.close;
        outcomeR = round2(diff / stopDist);
      }
    }

    if (outcomeR > 0) {
      wins++;
      grossWinR += outcomeR;
    } else {
      grossLossR += Math.abs(outcomeR);
    }

    equity = equity * (1 + outcomeR * 0.01);
    if (equity > peak) peak = equity;
    const dd = ((peak - equity) / peak) * 100;
    if (dd > maxDd) maxDd = dd;
  }

  const totalSignals = buySignals + sellSignals;
  const winRatePct = totalSignals > 0 ? round2((wins / totalSignals) * 100) : 0;
  const falsePositivePct = totalSignals > 0 ? round2(100 - winRatePct) : 0;
  const avgReturnR =
    totalSignals > 0 ? round2((grossWinR - grossLossR) / totalSignals) : 0;
  const profitFactor =
    grossLossR > 0 ? round2(grossWinR / grossLossR) : grossWinR > 0 ? 3.0 : 0;

  return {
    symbol,
    timeframe,
    barsTested: candles.length - minLookback,
    totalSignals,
    buySignals,
    sellSignals,
    winRatePct,
    falsePositivePct,
    avgReturnR,
    profitFactor,
    maxDrawdownPct: round2(maxDd),
  };
}
