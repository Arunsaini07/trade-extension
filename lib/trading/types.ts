export type MarketRegion = 'US' | 'NSE';

export type SkillId =
  | 'scanner'
  | 'news'
  | 'entry'
  | 'exit'
  | 'timemachine'
  | 'risk'
  | 'budget'
  | 'broker'
  | 'alerts'
  | 'analyst'
  | 'congress';

export interface CandlePoint {
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface MarketQuote {
  symbol: string;
  name: string;
  market: MarketRegion;
  currency: 'USD' | 'INR';
  price: number;
  change: number;
  changePct: number;
  open: number;
  high: number;
  low: number;
  prevClose: number;
  volume: number;
  avgVolume: number;
  vwap: number;
  rsi14: number;
  ema9: number;
  ema21: number;
  atr14: number;
  candles: CandlePoint[];
  source: 'live' | 'snapshot';
  updatedAt: string;
}

export type SetupTag =
  | 'Momentum Breakout'
  | 'VWAP Pullback'
  | 'Oversold Bounce'
  | 'Volume Surge'
  | 'Range Compression';

export interface ScannerCandidate {
  symbol: string;
  name: string;
  market: MarketRegion;
  currency: 'USD' | 'INR';
  price: number;
  changePct: number;
  relativeVolume: number;
  rsi14: number;
  vwapDeltaPct: number;
  setupType: SetupTag;
  score: number;
}

export interface EntryChecklistItem {
  label: string;
  passed: boolean;
  detail: string;
}

export interface EntryPlan {
  symbol: string;
  bias: 'LONG' | 'SHORT' | 'WAIT';
  entryZoneLow: number;
  entryZoneHigh: number;
  breakoutTrigger: number;
  vwapPullback: number;
  checklist: EntryChecklistItem[];
  readinessScore: number;
}

export interface ExitPlan {
  symbol: string;
  side: 'BUY' | 'SELL';
  entryPrice: number;
  stopLoss: number;
  stopDistancePct: number;
  target1: number;
  target2: number;
  target3: number;
  trailingStopAtr: number;
  riskRewardRatio: number;
}

export interface BudgetInput {
  accountBalance: number;
  riskPct: number;
  cashBufferPct: number;
  entryPrice: number;
  stopLoss: number;
}

export interface BudgetCalculation {
  accountBalance: number;
  maxDollarRisk: number;
  usableBuyingPower: number;
  riskPerShare: number;
  recommendedShares: number;
  positionValue: number;
  cashRemaining: number;
  actualRiskDollars: number;
  blockedReason: string | null;
}

export interface RiskInput {
  accountBalance: number;
  maxDailyLossPct: number;
  realizedDailyPnl: number;
  openPositionRiskDollars: number;
  proposedTradeRiskDollars: number;
}

export interface RiskAssessment {
  dailyLossLimitDollars: number;
  remainingLossBudget: number;
  totalProjectedRiskPct: number;
  status: 'CLEAR' | 'CAUTION' | 'LOCKED';
  reason: string;
}

export interface TimeMachineInput {
  startingCapital: number;
  winRatePct: number;
  rewardToRisk: number;
  riskPerTradePct: number;
  tradesCount: number;
  simulations: number;
}

export interface TimeMachineResult {
  simulations: number;
  tradesCount: number;
  expectancyR: number;
  medianEndingCapital: number;
  p10EndingCapital: number;
  p90EndingCapital: number;
  medianMaxDrawdownPct: number;
  profitProbabilityPct: number;
  samplePaths: number[][];
}

export interface PaperOrder {
  id: string;
  symbol: string;
  currency: 'USD' | 'INR';
  side: 'BUY' | 'SELL';
  shares: number;
  entryPrice: number;
  stopLoss: number;
  targetPrice: number;
  notional: number;
  status: 'OPEN' | 'CLOSED';
  createdAt: string;
  confirmedByHuman: true;
}

export interface PriceAlert {
  id: string;
  symbol: string;
  condition: 'ABOVE' | 'BELOW' | 'RSI_BELOW' | 'RSI_ABOVE';
  threshold: number;
  active: boolean;
  createdAt: string;
}

export interface NewsCatalyst {
  id: string;
  symbol: string;
  headline: string;
  source: string;
  publishedAt: string;
  filingType: '8-K' | 'News' | 'Earnings' | 'Macro';
  impact: 'Positive' | 'Negative' | 'Neutral';
}

export interface EarningsReport {
  symbol: string;
  quarter: string;
  reportDate: string;
  epsEstimate: number;
  epsActual: number | null;
  revenueEstimateB: number;
  revenueActualB: number | null;
  impliedMovePct: number;
  historicalAvgMovePct: number;
  summary: string;
}

export interface CongressDisclosure {
  id: string;
  politician: string;
  chamber: 'House' | 'Senate';
  party: 'D' | 'R';
  symbol: string;
  transactionType: 'Purchase' | 'Sale';
  amountRange: string;
  filedDate: string;
  transactionDate: string;
}

export interface ExtensionConfig {
  defaultMarket: MarketRegion;
  accountBalance: number;
  riskPerTradePct: number;
  cashBufferPct: number;
  maxDailyLossPct: number;
  autoDetectTicker: boolean;
  enableSidePanel: boolean;
  apiBridgeUrl: string;
}
