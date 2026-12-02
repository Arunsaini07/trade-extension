import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assessRiskGuardrails,
  buildEntryPlan,
  buildExitPlan,
  calculateBudgetAndSizing,
  computeATR,
  computeEMA,
  computeRSI,
  computeVWAP,
  runTimeMachineSimulation,
  scanUniverse,
} from './engine';
import { SNAPSHOT_QUOTES } from './seed-data';

test('technical indicators return bounded deterministic values', () => {
  const quote = SNAPSHOT_QUOTES[0];
  const closes = quote.candles.map((c) => c.close);
  const rsi = computeRSI(closes, 14);
  const ema9 = computeEMA(closes, 9);
  const atr = computeATR(quote.candles, 14);
  const vwap = computeVWAP(quote.candles);

  assert.ok(rsi >= 0 && rsi <= 100);
  assert.ok(ema9 > 0);
  assert.ok(atr > 0);
  assert.ok(vwap > 0);
});

test('entry and exit plans enforce stop direction for BUY and SELL', () => {
  const quote = SNAPSHOT_QUOTES[0];
  const entry = buildEntryPlan(quote);
  assert.equal(entry.checklist.length, 4);
  assert.ok(entry.readinessScore >= 0 && entry.readinessScore <= 100);

  const buyExit = buildExitPlan(100, 2, 'BUY', 'TEST');
  assert.ok(buyExit.stopLoss < buyExit.entryPrice);
  assert.ok(buyExit.target1 > buyExit.entryPrice);
  assert.ok(buyExit.target3 > buyExit.target2);

  const sellExit = buildExitPlan(100, 2, 'SELL', 'TEST');
  assert.ok(sellExit.stopLoss > sellExit.entryPrice);
  assert.ok(sellExit.target1 < sellExit.entryPrice);
});

test('budget manager enforces risk cap and cash buffer strictly', () => {
  const calc = calculateBudgetAndSizing({
    accountBalance: 10000,
    riskPct: 1,
    cashBufferPct: 20,
    entryPrice: 100,
    stopLoss: 98,
  });
  // Max dollar risk = 100, riskPerShare = 2 -> 50 shares; cash cap = 8000 / 100 = 80 shares -> 50 shares
  assert.equal(calc.recommendedShares, 50);
  assert.equal(calc.positionValue, 5000);
  assert.equal(calc.cashRemaining, 5000);
  assert.equal(calc.blockedReason, null);

  const blocked = calculateBudgetAndSizing({
    accountBalance: 1000,
    riskPct: 1,
    cashBufferPct: 90,
    entryPrice: 500,
    stopLoss: 490,
  });
  assert.equal(blocked.recommendedShares, 0);
  assert.ok(blocked.blockedReason !== null);
});

test('risk manager locks trading when daily loss limit is breached', () => {
  const clear = assessRiskGuardrails({
    accountBalance: 20000,
    maxDailyLossPct: 3,
    realizedDailyPnl: -100,
    openPositionRiskDollars: 100,
    proposedTradeRiskDollars: 150,
  });
  assert.equal(clear.status, 'CLEAR');

  const locked = assessRiskGuardrails({
    accountBalance: 20000,
    maxDailyLossPct: 3,
    realizedDailyPnl: -650,
    openPositionRiskDollars: 0,
    proposedTradeRiskDollars: 100,
  });
  assert.equal(locked.status, 'LOCKED');
});

test('time machine Monte Carlo simulation is deterministic with fixed seed', () => {
  const a = runTimeMachineSimulation(
    {
      startingCapital: 25000,
      winRatePct: 55,
      rewardToRisk: 2.0,
      riskPerTradePct: 1.0,
      tradesCount: 40,
      simulations: 200,
    },
    12345
  );
  const b = runTimeMachineSimulation(
    {
      startingCapital: 25000,
      winRatePct: 55,
      rewardToRisk: 2.0,
      riskPerTradePct: 1.0,
      tradesCount: 40,
      simulations: 200,
    },
    12345
  );

  assert.equal(a.medianEndingCapital, b.medianEndingCapital);
  assert.equal(a.expectancyR, 0.65);
  assert.equal(a.samplePaths.length, 12);
});

test('scanner returns candidates sorted descending by setup score', () => {
  const results = scanUniverse(SNAPSHOT_QUOTES, 'ALL');
  assert.equal(results.length, SNAPSHOT_QUOTES.length);
  for (let i = 1; i < results.length; i++) {
    assert.ok(results[i - 1].score >= results[i].score);
  }
});
