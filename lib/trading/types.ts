export type MarketRegion = 'US' | 'NSE';

export type SkillId =
  | 'decision'
  | 'mtf'
  | 'strategies'
  | 'opportunities'
  | 'scanner'
  | 'entry'
  | 'exit'
  | 'budget'
  | 'risk'
  | 'timemachine'
  | 'broker'
  | 'news'
  | 'alerts'
  | 'analyst'
  | 'congress';

export type TimeframeId =
  | '1m'
  | '3m'
  | '5m'
  | '10m'
  | '15m'
  | '30m'
  | '1h'
  | '4h'
  | '1d'
  | '1wk';

export type SignalAction = 'Strong BUY' | 'BUY' | 'HOLD' | 'SELL' | 'Strong SELL';
export type TrendDirection = 'Bullish' | 'Bearish' | 'Neutral';
export type TradingStyle = 'Scalping' | 'Intraday' | 'Momentum' | 'Swing';

export interface CandlePoint {
  time: string;
  timestamp?: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface DataFreshness {
  source: 'live' | 'snapshot' | 'limited';
  lastBarTime: string;
  ageMinutes: number;
  isFresh: boolean;
  note: string;
}

export interface MarketQuote {
  symbol: string;
  name: string;
  market: MarketRegion;
  exchange?: string;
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
  freshness?: DataFreshness;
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
  tradesPlacedToday?: number;
  maxTradesPerDay?: number;
  proposedRiskReward?: number;
  minRiskReward?: number;
}

export interface RiskAssessment {
  dailyLossLimitDollars: number;
  remainingLossBudget: number;
  totalProjectedRiskPct: number;
  tradesRemainingToday: number;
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

export interface StrategyWeights {
  trend: number;
  priceAction: number;
  momentum: number;
  volume: number;
  multiTimeframe: number;
}

export interface StrategySignalItem {
  id: string;
  name: string;
  category: 'Trend Following' | 'Momentum' | 'Price Action' | 'Volume Analysis' | 'Advanced Concepts';
  direction: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
  score: number; // -100 to +100
  detail: string;
  enabled: boolean;
}

export interface TechnicalSnapshot {
  timeframe: TimeframeId;
  available: boolean;
  barCount: number;
  source: 'live' | 'resampled' | 'snapshot' | 'unavailable';
  price: number;
  ema9: number;
  ema20: number;
  ema50: number;
  sma50: number;
  sma200: number;
  rsi14: number;
  macdLine: number;
  macdSignal: number;
  macdHist: number;
  stochK: number;
  stochD: number;
  supertrendDir: 'UP' | 'DOWN';
  supertrendLevel: number;
  adx14: number;
  bbUpper: number;
  bbMiddle: number;
  bbLower: number;
  atr14: number;
  vwap: number;
  relVolume: number;
  support: number;
  resistance: number;
  pivotPoint: number;
  pivotR1: number;
  pivotS1: number;
  fib382: number;
  fib500: number;
  fib618: number;
  marketStructure: 'HH/HL Uptrend' | 'LH/LL Downtrend' | 'Consolidation';
  candlestickPatterns: string[];
  advancedConcepts: string[];
  trend: TrendDirection;
  signal: 'BUY' | 'SELL' | 'HOLD';
  confirmation: string;
  score: number; // -100 to +100
}

export interface MultiTimeframeBundle {
  symbol: string;
  name: string;
  exchange: string;
  currency: 'USD' | 'INR';
  activeTimeframe: TimeframeId;
  freshness: DataFreshness;
  timeframes: Record<TimeframeId, TechnicalSnapshot>;
}

export interface PillarScore {
  pillar: 'Trend Analysis' | 'Price Action' | 'Momentum' | 'Volume Confirmation' | 'Multi-Timeframe';
  weightPct: number;
  rawScore: number; // -100 to +100
  weightedContribution: number;
  summary: string;
}

export interface TradingDecision {
  stockName: string;
  symbol: string;
  currentPrice: number;
  currency: 'USD' | 'INR';
  signal: SignalAction;
  entryZoneLow: number;
  entryZoneHigh: number;
  stopLoss: number;
  target1: number;
  target2: number;
  target3: number;
  riskRewardRatio: number;
  invalidationLevel: number;
  confidenceScore: number; // 0 to 100 strategy agreement score
  trendStrengthLabel: string;
  strategyAgreementPct: number;
  supportingStrategies: StrategySignalItem[];
  opposingSignals: StrategySignalItem[];
  neutralSignals: StrategySignalItem[];
  pillars: PillarScore[];
  reasons: string[];
  blockedByRiskOrFreshness: string | null;
  timestamp: string;
  analyzedTimeframes: TimeframeId[];
  tradingStyle: TradingStyle;
}

export type OpportunityEventType =
  | 'SIGNAL_DETECTED'
  | 'ENTRY_CONFIRMED'
  | 'TARGET_ACHIEVED'
  | 'STOP_HIT'
  | 'SIGNAL_INVALIDATED'
  | 'EXPIRED';

export interface TradingOpportunity {
  id: string;
  fingerprint: string;
  symbol: string;
  stockName: string;
  currency: 'USD' | 'INR';
  timeframe: TimeframeId;
  signal: SignalAction;
  eventType: OpportunityEventType;
  entryZoneLow: number;
  entryZoneHigh: number;
  stopLoss: number;
  target1: number;
  target2: number;
  riskRewardRatio: number;
  confidenceScore: number;
  reasons: string[];
  detectedAt: string;
  expiresAt: string;
  status: 'ACTIVE' | 'CLOSED' | 'EXPIRED';
}

export interface MarketIndexSummary {
  symbol: string;
  name: string;
  price: number;
  changePct: number;
  trend: TrendDirection;
  source: 'live' | 'snapshot';
}

export interface BacktestMetrics {
  symbol: string;
  timeframe: TimeframeId;
  barsTested: number;
  totalSignals: number;
  buySignals: number;
  sellSignals: number;
  winRatePct: number;
  falsePositivePct: number;
  avgReturnR: number;
  profitFactor: number;
  maxDrawdownPct: number;
}

export interface ExtensionConfig {
  defaultMarket: MarketRegion;
  accountBalance: number;
  riskPerTradePct: number;
  cashBufferPct: number;
  maxDailyLossPct: number;
  maxTradesPerDay: number;
  minRiskReward: number;
  analysisIntervalSec: number;
  tradingStyle: TradingStyle;
  weights: StrategyWeights;
  autoDetectTicker: boolean;
  enableSidePanel: boolean;
  enableNotifications: boolean;
  apiBridgeUrl: string;
}
