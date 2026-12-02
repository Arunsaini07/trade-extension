import type {
  BudgetCalculation,
  BudgetInput,
  CandlePoint,
  EntryPlan,
  ExitPlan,
  MarketQuote,
  RiskAssessment,
  RiskInput,
  ScannerCandidate,
  SetupTag,
  TimeMachineInput,
  TimeMachineResult,
} from './types';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function computeEMA(values: number[], period: number): number {
  if (values.length === 0) return 0;
  const k = 2 / (period + 1);
  let ema = values[0];
  for (let i = 1; i < values.length; i++) {
    ema = values[i] * k + ema * (1 - k);
  }
  return round2(ema);
}

export function computeRSI(closes: number[], period = 14): number {
  if (closes.length < 2) return 50;
  const lookback = Math.min(period, closes.length - 1);
  let gains = 0;
  let losses = 0;
  const startIdx = closes.length - lookback;
  for (let i = startIdx; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gains += diff;
    else losses += Math.abs(diff);
  }
  const avgGain = gains / lookback;
  const avgLoss = losses / lookback;
  if (avgLoss === 0) return avgGain === 0 ? 50 : 100;
  const rs = avgGain / avgLoss;
  return round2(100 - 100 / (1 + rs));
}

export function computeATR(candles: CandlePoint[], period = 14): number {
  if (candles.length === 0) return 0;
  if (candles.length === 1) return round2(candles[0].high - candles[0].low);
  const trs: number[] = [];
  for (let i = 1; i < candles.length; i++) {
    const curr = candles[i];
    const prevClose = candles[i - 1].close;
    const tr = Math.max(
      curr.high - curr.low,
      Math.abs(curr.high - prevClose),
      Math.abs(curr.low - prevClose)
    );
    trs.push(tr);
  }
  const slice = trs.slice(-Math.min(period, trs.length));
  const avg = slice.reduce((sum, val) => sum + val, 0) / slice.length;
  return round2(avg);
}

export function computeVWAP(candles: CandlePoint[]): number {
  if (candles.length === 0) return 0;
  let pvSum = 0;
  let volSum = 0;
  for (const c of candles) {
    const typical = (c.high + c.low + c.close) / 3;
    const vol = Math.max(c.volume, 1);
    pvSum += typical * vol;
    volSum += vol;
  }
  return volSum === 0 ? 0 : round2(pvSum / volSum);
}

export function buildEntryPlan(quote: MarketQuote): EntryPlan {
  const relVol = quote.avgVolume > 0 ? quote.volume / quote.avgVolume : 1;
  const aboveVwap = quote.price >= quote.vwap;
  const emaBullish = quote.ema9 >= quote.ema21;
  const rsiBalanced = quote.rsi14 >= 42 && quote.rsi14 <= 68;
  const volumeConfirmed = relVol >= 1.1;

  const checklist = [
    {
      label: 'VWAP Structure',
      passed: aboveVwap,
      detail: aboveVwap
        ? `Price (${quote.price.toFixed(2)}) holding above VWAP (${quote.vwap.toFixed(2)})`
        : `Price (${quote.price.toFixed(2)}) trading below VWAP (${quote.vwap.toFixed(2)})`,
    },
    {
      label: 'EMA 9/21 Trend Alignment',
      passed: emaBullish,
      detail: emaBullish
        ? `9 EMA (${quote.ema9.toFixed(2)}) > 21 EMA (${quote.ema21.toFixed(2)})`
        : `9 EMA (${quote.ema9.toFixed(2)}) < 21 EMA (${quote.ema21.toFixed(2)})`,
    },
    {
      label: 'RSI Momentum Window',
      passed: rsiBalanced,
      detail: `RSI(14) at ${quote.rsi14.toFixed(1)} (target 42–68 without overextension)`,
    },
    {
      label: 'Relative Volume Expansion',
      passed: volumeConfirmed,
      detail: `${relVol.toFixed(2)}x average volume`,
    },
  ];

  const passedCount = checklist.filter((c) => c.passed).length;
  const bias: EntryPlan['bias'] =
    passedCount >= 3 ? 'LONG' : !aboveVwap && !emaBullish ? 'SHORT' : 'WAIT';

  const vwapPullback = round2(quote.vwap);
  const halfAtr = Math.max(quote.atr14 * 0.35, quote.price * 0.0025);
  const entryZoneLow = round2(Math.min(quote.price, vwapPullback) - halfAtr * 0.4);
  const entryZoneHigh = round2(Math.max(quote.price, vwapPullback) + halfAtr * 0.3);
  const breakoutTrigger = round2(quote.high + Math.max(quote.atr14 * 0.1, 0.05));

  return {
    symbol: quote.symbol,
    bias,
    entryZoneLow,
    entryZoneHigh,
    breakoutTrigger,
    vwapPullback,
    checklist,
    readinessScore: Math.round((passedCount / checklist.length) * 100),
  };
}

export function buildExitPlan(
  entryPrice: number,
  atr14: number,
  side: 'BUY' | 'SELL',
  symbol = ''
): ExitPlan {
  const safePrice = Math.max(entryPrice, 0.01);
  const safeAtr = Math.max(atr14, safePrice * 0.008);
  const stopDist = round2(safeAtr * 1.25);

  if (side === 'BUY') {
    const stopLoss = round2(Math.max(0.01, safePrice - stopDist));
    const actualRisk = Math.max(0.01, safePrice - stopLoss);
    return {
      symbol,
      side,
      entryPrice: round2(safePrice),
      stopLoss,
      stopDistancePct: round2((actualRisk / safePrice) * 100),
      target1: round2(safePrice + actualRisk * 1.5),
      target2: round2(safePrice + actualRisk * 2.0),
      target3: round2(safePrice + actualRisk * 3.0),
      trailingStopAtr: round2(safeAtr * 1.5),
      riskRewardRatio: 2.0,
    };
  }

  const stopLoss = round2(safePrice + stopDist);
  const actualRisk = Math.max(0.01, stopLoss - safePrice);
  return {
    symbol,
    side,
    entryPrice: round2(safePrice),
    stopLoss,
    stopDistancePct: round2((actualRisk / safePrice) * 100),
    target1: round2(Math.max(0.01, safePrice - actualRisk * 1.5)),
    target2: round2(Math.max(0.01, safePrice - actualRisk * 2.0)),
    target3: round2(Math.max(0.01, safePrice - actualRisk * 3.0)),
    trailingStopAtr: round2(safeAtr * 1.5),
    riskRewardRatio: 2.0,
  };
}

export function calculateBudgetAndSizing(input: BudgetInput): BudgetCalculation {
  const accountBalance = Math.max(0, input.accountBalance);
  const riskPct = Math.max(0, Math.min(25, input.riskPct));
  const cashBufferPct = Math.max(0, Math.min(90, input.cashBufferPct));
  const entryPrice = Math.max(0, input.entryPrice);
  const stopLoss = Math.max(0, input.stopLoss);

  const maxDollarRisk = round2(accountBalance * (riskPct / 100));
  const usableBuyingPower = round2(accountBalance * (1 - cashBufferPct / 100));
  const riskPerShare = round2(Math.abs(entryPrice - stopLoss));

  if (accountBalance <= 0 || entryPrice <= 0) {
    return {
      accountBalance,
      maxDollarRisk,
      usableBuyingPower,
      riskPerShare,
      recommendedShares: 0,
      positionValue: 0,
      cashRemaining: accountBalance,
      actualRiskDollars: 0,
      blockedReason: 'Account balance and entry price must be greater than zero.',
    };
  }

  if (riskPerShare <= 0) {
    return {
      accountBalance,
      maxDollarRisk,
      usableBuyingPower,
      riskPerShare: 0,
      recommendedShares: 0,
      positionValue: 0,
      cashRemaining: accountBalance,
      actualRiskDollars: 0,
      blockedReason: 'Stop-loss price cannot equal entry price.',
    };
  }

  const sharesByRisk = Math.floor(maxDollarRisk / riskPerShare);
  const sharesByCash = Math.floor(usableBuyingPower / entryPrice);
  const recommendedShares = Math.max(0, Math.min(sharesByRisk, sharesByCash));
  const positionValue = round2(recommendedShares * entryPrice);
  const cashRemaining = round2(accountBalance - positionValue);
  const actualRiskDollars = round2(recommendedShares * riskPerShare);

  let blockedReason: string | null = null;
  if (recommendedShares === 0) {
    blockedReason =
      sharesByCash === 0
        ? 'Insufficient buying power after preserving required cash buffer.'
        : 'Stop distance exceeds allowed per-trade dollar risk for 1 share.';
  }

  return {
    accountBalance,
    maxDollarRisk,
    usableBuyingPower,
    riskPerShare,
    recommendedShares,
    positionValue,
    cashRemaining,
    actualRiskDollars,
    blockedReason,
  };
}

export function assessRiskGuardrails(input: RiskInput): RiskAssessment {
  const balance = Math.max(1, input.accountBalance);
  const dailyLossLimitDollars = round2(balance * (Math.max(0.1, input.maxDailyLossPct) / 100));
  const realizedLoss = input.realizedDailyPnl < 0 ? Math.abs(input.realizedDailyPnl) : 0;
  const remainingLossBudget = round2(Math.max(0, dailyLossLimitDollars - realizedLoss));
  const combinedRisk =
    realizedLoss +
    Math.max(0, input.openPositionRiskDollars) +
    Math.max(0, input.proposedTradeRiskDollars);
  const totalProjectedRiskPct = round2((combinedRisk / balance) * 100);
  const maxTrades = Math.max(1, input.maxTradesPerDay ?? 5);
  const placedToday = Math.max(0, input.tradesPlacedToday ?? 0);
  const tradesRemainingToday = Math.max(0, maxTrades - placedToday);

  if (placedToday >= maxTrades) {
    return {
      dailyLossLimitDollars,
      remainingLossBudget,
      totalProjectedRiskPct,
      tradesRemainingToday: 0,
      status: 'LOCKED',
      reason: `Overtrading protection: max ${maxTrades} trades/day reached.`,
    };
  }

  if (
    typeof input.proposedRiskReward === 'number' &&
    typeof input.minRiskReward === 'number' &&
    input.proposedRiskReward < input.minRiskReward
  ) {
    return {
      dailyLossLimitDollars,
      remainingLossBudget,
      totalProjectedRiskPct,
      tradesRemainingToday,
      status: 'LOCKED',
      reason: `Risk-to-reward (1:${input.proposedRiskReward.toFixed(2)}) is below minimum 1:${input.minRiskReward.toFixed(2)}.`,
    };
  }

  if (realizedLoss >= dailyLossLimitDollars) {
    return {
      dailyLossLimitDollars,
      remainingLossBudget: 0,
      totalProjectedRiskPct,
      tradesRemainingToday,
      status: 'LOCKED',
      reason: 'Daily max loss limit reached. New entries are blocked for today.',
    };
  }

  if (combinedRisk > dailyLossLimitDollars) {
    return {
      dailyLossLimitDollars,
      remainingLossBudget,
      totalProjectedRiskPct,
      tradesRemainingToday,
      status: 'LOCKED',
      reason: 'Proposed trade plus open risk exceeds remaining daily loss budget.',
    };
  }

  if (combinedRisk >= dailyLossLimitDollars * 0.7 || tradesRemainingToday <= 1) {
    return {
      dailyLossLimitDollars,
      remainingLossBudget,
      totalProjectedRiskPct,
      tradesRemainingToday,
      status: 'CAUTION',
      reason: 'Approaching daily drawdown or trade count limit. Tighten size.',
    };
  }

  return {
    dailyLossLimitDollars,
    remainingLossBudget,
    totalProjectedRiskPct,
    tradesRemainingToday,
    status: 'CLEAR',
    reason: 'Within daily drawdown, trade count, and per-trade exposure rules.',
  };
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function runTimeMachineSimulation(
  input: TimeMachineInput,
  seed = 20261202
): TimeMachineResult {
  const sims = Math.max(50, Math.min(2000, Math.round(input.simulations)));
  const trades = Math.max(5, Math.min(200, Math.round(input.tradesCount)));
  const winProb = Math.max(0.05, Math.min(0.95, input.winRatePct / 100));
  const riskFraction = Math.max(0.001, Math.min(0.15, input.riskPerTradePct / 100));
  const rr = Math.max(0.2, Math.min(10, input.rewardToRisk));
  const startCap = Math.max(100, input.startingCapital);

  const rand = mulberry32(seed);
  const endingCapitals: number[] = [];
  const maxDrawdowns: number[] = [];
  const samplePaths: number[][] = [];

  for (let s = 0; s < sims; s++) {
    let equity = startCap;
    let peak = startCap;
    let maxDd = 0;
    const path = s < 12 ? [round2(startCap)] : null;

    for (let t = 0; t < trades; t++) {
      const riskDollars = equity * riskFraction;
      const won = rand() < winProb;
      equity += won ? riskDollars * rr : -riskDollars;
      if (equity < 1) equity = 1;
      if (equity > peak) peak = equity;
      const dd = ((peak - equity) / peak) * 100;
      if (dd > maxDd) maxDd = dd;
      if (path) path.push(round2(equity));
    }

    endingCapitals.push(equity);
    maxDrawdowns.push(maxDd);
    if (path) samplePaths.push(path);
  }

  endingCapitals.sort((a, b) => a - b);
  maxDrawdowns.sort((a, b) => a - b);

  const p10Idx = Math.floor(sims * 0.1);
  const p50Idx = Math.floor(sims * 0.5);
  const p90Idx = Math.floor(sims * 0.9);
  const profitableCount = endingCapitals.filter((c) => c > startCap).length;
  const expectancyR = round2(winProb * rr - (1 - winProb) * 1);

  return {
    simulations: sims,
    tradesCount: trades,
    expectancyR,
    medianEndingCapital: round2(endingCapitals[p50Idx]),
    p10EndingCapital: round2(endingCapitals[p10Idx]),
    p90EndingCapital: round2(endingCapitals[p90Idx]),
    medianMaxDrawdownPct: round2(maxDrawdowns[p50Idx]),
    profitProbabilityPct: round2((profitableCount / sims) * 100),
    samplePaths,
  };
}

export function scanUniverse(
  quotes: MarketQuote[],
  setupFilter: 'ALL' | SetupTag = 'ALL'
): ScannerCandidate[] {
  const mapped = quotes.map((q) => {
    const relVol = q.avgVolume > 0 ? round2(q.volume / q.avgVolume) : 1;
    const vwapDeltaPct = q.vwap > 0 ? round2(((q.price - q.vwap) / q.vwap) * 100) : 0;

    let setupType: SetupTag = 'Range Compression';
    if (q.changePct >= 1.8 && relVol >= 1.25 && q.price > q.vwap) {
      setupType = 'Momentum Breakout';
    } else if (Math.abs(vwapDeltaPct) <= 0.8 && q.ema9 >= q.ema21) {
      setupType = 'VWAP Pullback';
    } else if (q.rsi14 <= 38) {
      setupType = 'Oversold Bounce';
    } else if (relVol >= 1.4) {
      setupType = 'Volume Surge';
    }

    const score = Math.min(
      99,
      Math.max(
        35,
        Math.round(
          50 +
            Math.min(relVol, 2.5) * 12 +
            (q.price > q.vwap ? 10 : -5) +
            (q.ema9 > q.ema21 ? 8 : 0) +
            (q.rsi14 >= 45 && q.rsi14 <= 66 ? 10 : 0)
        )
      )
    );

    return {
      symbol: q.symbol,
      name: q.name,
      market: q.market,
      currency: q.currency,
      price: q.price,
      changePct: q.changePct,
      relativeVolume: relVol,
      rsi14: q.rsi14,
      vwapDeltaPct,
      setupType,
      score,
    };
  });

  const filtered =
    setupFilter === 'ALL' ? mapped : mapped.filter((item) => item.setupType === setupFilter);

  return filtered.sort((a, b) => b.score - a.score);
}
