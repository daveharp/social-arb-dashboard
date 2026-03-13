import type {
  BacktestReport,
  HealthData,
  HistoryPoint,
  PolyPortfolio,
  PolyStats,
  PolyTrade,
  QuotePoint,
  SelectedWatchlistResponse,
  Signal,
  StrategyCandidate,
  StrategyHealth,
  TickerHistory,
} from './types';

// Q5 FIX: allow overriding the API base via VITE_API_BASE env var (e.g. for staging/prod)
const BASE = import.meta.env.VITE_API_BASE ?? '/api';

async function get<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE}${path}`);
  if (!res.ok) throw new Error(`API ${path} → ${res.status}`);
  return res.json() as Promise<T>;
}

async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => res.statusText);
    throw new Error(`API POST ${path} → ${res.status}: ${text}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  health: ()                              => get<HealthData>('/health'),
  signals: ()                             => get<Signal[]>('/signals'),
  history: (limit = 30)                   => get<Record<string, HistoryPoint[]>>(`/signals/history?limit=${limit}`),
  ticker:  (ticker: string)               => get<TickerHistory>(`/signals/${ticker}`),
  selectedWatchlist: ()                   => get<SelectedWatchlistResponse>('/watchlist/selected'),
  backtest: ()                            => get<BacktestReport>('/backtest'),
  quotes: (symbols: string[])             => get<Record<string, QuotePoint | null>>(`/quotes?symbols=${encodeURIComponent(symbols.join(','))}`),

  // Strategy Lab
  strategyHealth: ()                      => get<StrategyHealth>('/strategy/health'),
  strategyCandidates: (rec?: string, limit = 100) => get<StrategyCandidate[]>(
    `/strategy/candidates?limit=${limit}${rec ? `&recommendation=${rec}` : ''}`
  ),
  strategyEvaluate: (ticker: string)      => post<StrategyCandidate>('/strategy/evaluate', { ticker }),

  // Polymarket Autopilot
  polyPortfolio: ()                       => get<PolyPortfolio>('/polymarket/portfolio'),
  polyTrades: (limit = 50)                => get<{ trades: PolyTrade[] }>(`/polymarket/trades?limit=${limit}`),
  polyStats: ()                           => get<PolyStats>('/polymarket/stats'),
};
