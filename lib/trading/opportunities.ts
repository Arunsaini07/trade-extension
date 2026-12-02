import type {
  TimeframeId,
  TradingDecision,
  TradingOpportunity,
} from './types';

export function buildOpportunityFingerprint(
  symbol: string,
  timeframe: TimeframeId,
  signal: TradingDecision['signal']
): string {
  return `${symbol.toUpperCase()}::${timeframe}::${signal}`;
}

export function evaluateOpportunityFeedUpdate(
  decision: TradingDecision,
  timeframe: TimeframeId,
  existingFeed: TradingOpportunity[],
  nowMs = Date.now(),
  ttlMinutes = 45
): {
  nextFeed: TradingOpportunity[];
  newAlert: TradingOpportunity | null;
} {
  const updatedFeed: TradingOpportunity[] = existingFeed.map((item) => ({ ...item }));
  let emittedAlert: TradingOpportunity | null = null;
  const nowIso = new Date(nowMs).toISOString();

  // 1. Check lifecycle transitions on existing active opportunities for this symbol
  for (let i = 0; i < updatedFeed.length; i++) {
    const opp = updatedFeed[i];
    if (opp.status !== 'ACTIVE') continue;

    if (Date.parse(opp.expiresAt) <= nowMs) {
      updatedFeed[i] = { ...opp, status: 'EXPIRED', eventType: 'EXPIRED' };
      continue;
    }

    if (opp.symbol !== decision.symbol) continue;

    const isBuy = opp.signal.includes('BUY');
    const p = decision.currentPrice;

    if ((isBuy && p >= opp.target1) || (!isBuy && p <= opp.target1)) {
      const hit: TradingOpportunity = {
        ...opp,
        status: 'CLOSED',
        eventType: 'TARGET_ACHIEVED',
        detectedAt: nowIso,
        reasons: [`Target 1 (${opp.target1.toFixed(2)}) reached at ${p.toFixed(2)}`, ...opp.reasons.slice(0, 2)],
      };
      updatedFeed[i] = hit;
      emittedAlert = hit;
      continue;
    }

    if ((isBuy && p <= opp.stopLoss) || (!isBuy && p >= opp.stopLoss)) {
      const stopHit: TradingOpportunity = {
        ...opp,
        status: 'CLOSED',
        eventType: 'STOP_HIT',
        detectedAt: nowIso,
        reasons: [`Stop-loss (${opp.stopLoss.toFixed(2)}) triggered at ${p.toFixed(2)}`],
      };
      updatedFeed[i] = stopHit;
      emittedAlert = stopHit;
      continue;
    }

    if (
      (isBuy && decision.signal.includes('SELL')) ||
      (!isBuy && decision.signal.includes('BUY'))
    ) {
      const inv: TradingOpportunity = {
        ...opp,
        status: 'CLOSED',
        eventType: 'SIGNAL_INVALIDATED',
        detectedAt: nowIso,
        reasons: [`Signal flipped to ${decision.signal} — setup invalidated`],
      };
      updatedFeed[i] = inv;
      emittedAlert = inv;
    }
  }

  if (emittedAlert) {
    return { nextFeed: updatedFeed.slice(0, 30), newAlert: emittedAlert };
  }

  // 2. Only detect new actionable BUY / SELL / Strong BUY / Strong SELL setups
  if (decision.signal === 'HOLD' || decision.blockedByRiskOrFreshness) {
    return { nextFeed: updatedFeed.slice(0, 30), newAlert: emittedAlert };
  }

  const fingerprint = buildOpportunityFingerprint(
    decision.symbol,
    timeframe,
    decision.signal
  );

  // Deduplicate unchanged active signal within active window
  const duplicateActive = updatedFeed.some(
    (item) => item.fingerprint === fingerprint && item.status === 'ACTIVE'
  );
  if (duplicateActive) {
    return { nextFeed: updatedFeed.slice(0, 30), newAlert: emittedAlert };
  }

  const inEntryZone =
    decision.currentPrice >= decision.entryZoneLow &&
    decision.currentPrice <= decision.entryZoneHigh;

  const created: TradingOpportunity = {
    id: `OPP-${nowMs.toString().slice(-6)}-${Math.floor(Math.random() * 90 + 10)}`,
    fingerprint,
    symbol: decision.symbol,
    stockName: decision.stockName,
    currency: decision.currency,
    timeframe,
    signal: decision.signal,
    eventType: inEntryZone ? 'ENTRY_CONFIRMED' : 'SIGNAL_DETECTED',
    entryZoneLow: decision.entryZoneLow,
    entryZoneHigh: decision.entryZoneHigh,
    stopLoss: decision.stopLoss,
    target1: decision.target1,
    target2: decision.target2,
    riskRewardRatio: decision.riskRewardRatio,
    confidenceScore: decision.confidenceScore,
    reasons: decision.reasons.slice(0, 5),
    detectedAt: nowIso,
    expiresAt: new Date(nowMs + ttlMinutes * 60_000).toISOString(),
    status: 'ACTIVE',
  };

  return {
    nextFeed: [created, ...updatedFeed].slice(0, 30),
    newAlert: created,
  };
}
