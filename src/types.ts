export interface KeywordScore {
  current: number;
  mean: number;
  stddev: number;
  zscore: number;
}

export interface TradeSignal {
  action: 'BUY' | 'SELL' | 'WATCH' | 'NO_ACTION';
  confidence: number;
  acceleration: number;
  reasons: string[];
  invalidation: string;
  thesis?: string;
  model_version?: string;
  phase?: 'DORMANT' | 'EARLY' | 'ACCELERATING' | 'CROWDED' | 'EXHAUSTING' | 'TRANSITION';
  score_v3?: number;
  components?: {
    source_health?: number;
    [k: string]: number | undefined;
  };
}

export interface Signal {
  ticker: string;
  name: string;
  composite_score: number;
  sources: string[];
  trade_signal?: TradeSignal;
  keywords: Record<string, KeywordScore>;
}

export interface HealthData {
  status: string;
  tickerCount: number;
  lastRun: string | null;
  signalsUpdatedAt?: string | null;
  signalsFile: boolean;
  dbFile: boolean;
}

export interface HistoryPoint {
  score: number;
  capturedAt: string;
}

export interface TickerHistory {
  ticker: string;
  sources: Record<string, Record<string, Array<{ value: number; capturedAt: string }>>>;
}

export interface SelectedWatchlistItem {
  ticker: string;
  name: string;
  liquidityDollarVol20: number;
  socialVelocity: number;
  selectionScore: number;
}

export interface SelectedWatchlistResponse {
  date: string | null;
  updatedAt: string | null;
  selected: string[];
  selectedDetails: SelectedWatchlistItem[];
}

export interface BacktestHorizon {
  horizon_runs: number;
  cases: number;
  total_rows?: number;
  coverage_pct?: number;
  buy_cases: number;
  sell_cases: number;
  watch_cases: number;
  no_action_cases: number;
  buy_precision: number;
  sell_precision: number;
  overall_precision: number;
  avg_fwd_return_buy_pct: number;
  avg_fwd_return_sell_pct: number;
  avg_fwd_return_all_pct: number;
}

export interface BacktestReport {
  model: string;
  generated_for: string;
  sample_rows: number;
  horizons: BacktestHorizon[];
}

export interface QuotePoint {
  price: number;
  asOf: string;
}

// ── Polymarket Autopilot ──────────────────────────────────────────────────────

export interface PolyPosition {
  id: number;
  market_id: string;
  question: string;
  outcome: string;
  quantity: number;
  entry_price: number;
  opened_at: string;
  strategy: string;
}

export interface PolyTrade {
  id: number;
  market_id: string;
  outcome: string;
  trade_type: 'BUY' | 'SELL';
  quantity: number;
  price: number;
  total_value: number;
  strategy: string;
  executed_at: string;
  pnl: number;
}

export interface PolyStrategyRow {
  strategy: string;
  trades: number;
  total_pnl: number;
}

export interface PolySnapshot {
  snapshot_date: string;
  portfolio_value: number;
  cash_balance: number;
}

export interface PolyPortfolio {
  portfolio_value: number;
  cash_balance: number;
  positions: PolyPosition[];
  snapshot: PolySnapshot | null;
  note?: string;
}

export interface PolyStats {
  strategies: PolyStrategyRow[];
  total_trades: number;
  win_rate: number;
  total_pnl: number;
  snapshots: PolySnapshot[];
}

// ── Strategy Lab ──────────────────────────────────────────────────────────────

export type StrategyRecommendation = 'buy' | 'watch' | 'avoid';

export interface StrategyCandidate {
  ticker: string;
  name: string;
  recommendation: StrategyRecommendation;
  conviction: number;
  score_v3: number | null;
  composite_score: number;
  phase: string | null;
  action: string | null;
  reasons: string[];
  risk_factors: string[];
  sources: string[];
  price: number | null;
  day_change_pct: number | null;
  source_health: number | null;
  acceleration: number | null;
  // Extended strategy fields
  entry_zone: string | null;
  stop_loss: string | null;
  target_zone: string | null;
  time_horizon: string | null;
  confidence: number | null;
  rationale: string | null;
  invalidation: string | null;
  risk_notes: string | null;
}

export interface StrategyHealth {
  status: string;
  signals_file: boolean;
  db_file: boolean;
  signal_count: number;
  candidate_count: number;
  buy_count: number;
  watch_count: number;
  avoid_count: number;
  evaluated_at: string;
}
