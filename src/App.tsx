import { useEffect, useMemo, useState } from 'react';
import { api } from './api';
import type { BacktestReport, HealthData, PolyPortfolio, PolyStats, PolyTrade, QuotePoint, SelectedWatchlistResponse, Signal } from './types';
import { SignalTable } from './components/SignalTable';
import { TickerDrawer } from './components/TickerDrawer';
import { ScoreBadge } from './components/ScoreBadge';
import { StrategyLab } from './components/StrategyLab';

// ── Helpers ──────────────────────────────────────────────────────────────────

/** Classify an API error message into something user-readable. */
function friendlyError(msg: string): string {
  if (/failed to fetch|networkerror|econnrefused|load failed/i.test(msg))
    return 'Cannot reach the API server. Make sure it is running: uvicorn api.main:app --port 8100';
  if (/401|unauthorized/i.test(msg))
    return 'Unauthorized — check your API credentials.';
  if (/403|forbidden/i.test(msg))
    return 'Access denied (403). Check server permissions.';
  if (/404/i.test(msg))
    return `Endpoint not found (404): ${msg}`;
  if (/500/i.test(msg))
    return `Server error (500) — check the backend logs.`;
  return msg;
}

function StatCard({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="rounded-xl border border-white/8 bg-slate-900 px-5 py-4">
      <p className="text-xs font-medium uppercase tracking-widest text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-bold text-white">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-slate-500">{sub}</p>}
    </div>
  );
}

type PortfolioRow = {
  symbol: string;
  purchasePrice: string;
  quantity: string;
};

const DEFAULT_PORTFOLIO_ROWS: PortfolioRow[] = Array.from({ length: 10 }, () => ({
  symbol: '',
  purchasePrice: '',
  quantity: '',
}));

// C2 FIX: safe localStorage read — JSON.parse can throw on corrupted values
function readPortfolioRows(): PortfolioRow[] {
  try {
    const raw = window.localStorage.getItem('socialArbPortfolioRows');
    if (!raw) return DEFAULT_PORTFOLIO_ROWS;
    const parsed = JSON.parse(raw) as PortfolioRow[];
    if (!Array.isArray(parsed)) return DEFAULT_PORTFOLIO_ROWS;
    const merged = [...DEFAULT_PORTFOLIO_ROWS];
    parsed.slice(0, 10).forEach((r, i) => {
      merged[i] = {
        symbol: String(r?.symbol ?? ''),
        purchasePrice: String(r?.purchasePrice ?? ''),
        quantity: String(r?.quantity ?? ''),
      };
    });
    return merged;
  } catch {
    return DEFAULT_PORTFOLIO_ROWS;
  }
}

function HotCard({ signal, onSelect }: { signal: Signal; onSelect: (s: Signal) => void }) {
  const topKw = Object.entries(signal.keywords).sort((a, b) => b[1].zscore - a[1].zscore)[0];
  return (
    <button
      onClick={() => onSelect(signal)}
      className="text-left rounded-xl border border-emerald-500/20 bg-emerald-950/30 p-5 transition hover:border-emerald-500/40 hover:bg-emerald-950/50"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-mono text-lg font-bold text-white">{signal.ticker}</p>
          <p className="text-sm text-slate-400">{signal.name}</p>
        </div>
        <ScoreBadge score={signal.composite_score} size="sm" />
      </div>
      {topKw && (
        <p className="mt-3 text-xs text-slate-500">
          Top signal: <span className="text-slate-300">"{topKw[0]}"</span>
          <span className="ml-1 text-emerald-400">{topKw[1].zscore >= 0 ? '+' : ''}{topKw[1].zscore.toFixed(2)}σ</span>
        </p>
      )}
      <div className="mt-2 flex flex-wrap gap-1">
        {signal.sources.map(s => (
          <span key={s} className="rounded bg-white/5 px-1.5 py-0.5 text-xs text-slate-400">{s}</span>
        ))}
      </div>
    </button>
  );
}

// U4 FIX: non-destructive toast for background refresh errors
function Toast({ message, onDismiss }: { message: string; onDismiss: () => void }) {
  useEffect(() => {
    const t = setTimeout(onDismiss, 6000);
    return () => clearTimeout(t);
  }, [onDismiss]);
  return (
    <div className="fixed bottom-4 right-4 z-50 flex items-start gap-3 rounded-xl border border-red-500/30 bg-red-950/90 px-4 py-3 shadow-2xl max-w-sm">
      <p className="text-sm text-red-200 flex-1">{message}</p>
      <button onClick={onDismiss} className="text-red-400 hover:text-red-200 text-xs shrink-0">✕</button>
    </div>
  );
}

export default function App() {
  const [signals, setSignals]   = useState<Signal[]>([]);
  const [health,  setHealth]    = useState<HealthData | null>(null);
  const [loading, setLoading]   = useState(true);
  // F8 FIX: separate initial error (full-page) vs background error (toast)
  const [error,   setError]     = useState<string | null>(null);
  const [bgError, setBgError]   = useState<string | null>(null);
  const [selected, setSelected] = useState<Signal | null>(null);
  const [selectedWatchlist, setSelectedWatchlist] = useState<SelectedWatchlistResponse | null>(null);
  const [backtest, setBacktest] = useState<BacktestReport | null>(null);
  const [activeTab, setActiveTab] = useState<'signals' | 'backtest' | 'strategy' | 'portfolio' | 'polymarket'>('signals');

  // C4 + U1 FIX: proper loading/error state for polymarket
  const [polyPortfolio, setPolyPortfolio] = useState<PolyPortfolio | null>(null);
  const [polyTrades, setPolyTrades] = useState<PolyTrade[]>([]);
  const [polyStats, setPolyStats] = useState<PolyStats | null>(null);
  const [polyLoading, setPolyLoading] = useState(false);
  const [polyError, setPolyError] = useState<string | null>(null);

  const [portfolioRows, setPortfolioRows] = useState<PortfolioRow[]>(readPortfolioRows);
  const [portfolioQuotes, setPortfolioQuotes] = useState<Record<string, QuotePoint | null>>({});

  // C1 FIX: Promise.allSettled so one failing endpoint doesn't wipe all state
  const refreshAll = async (isInitial = false) => {
    if (isInitial) setLoading(true);

    const [sigsResult, healthResult, watchlistResult, backtestResult] = await Promise.allSettled([
      api.signals(),
      api.health(),
      api.selectedWatchlist(),
      api.backtest(),
    ]);

    const errors: string[] = [];

    if (sigsResult.status === 'fulfilled') {
      setSignals(sigsResult.value);
    } else {
      errors.push(`Signals: ${sigsResult.reason?.message ?? 'failed'}`);
    }

    if (healthResult.status === 'fulfilled') {
      setHealth(healthResult.value);
    } else {
      errors.push(`Health: ${healthResult.reason?.message ?? 'failed'}`);
    }

    if (watchlistResult.status === 'fulfilled') {
      setSelectedWatchlist(watchlistResult.value);
    } else {
      errors.push(`Watchlist: ${watchlistResult.reason?.message ?? 'failed'}`);
    }

    if (backtestResult.status === 'fulfilled') {
      setBacktest(backtestResult.value);
    } else {
      // Backtest failing is non-critical — don't surface as a top-level error
      console.warn('Backtest fetch failed:', backtestResult.reason?.message);
    }

    if (isInitial) {
      setLoading(false);
      // U3 FIX: context-aware error message; only show full-page error if critical endpoints failed
      if (sigsResult.status === 'rejected') {
        setError(friendlyError(sigsResult.reason?.message ?? 'Failed to load signals'));
      } else if (errors.length > 0) {
        setError(null); // non-critical partial failures — show toast instead
        setBgError(errors.join(' · '));
      } else {
        setError(null);
      }
    } else {
      // U4 FIX: background refresh failures → non-destructive toast, never replace UI
      if (errors.length > 0) {
        setBgError(`Background refresh: ${errors.join(' · ')}`);
      }
    }
  };

  useEffect(() => {
    let cancelled = false;

    const doRefresh = async (isInitial: boolean) => {
      if (cancelled) return;
      await refreshAll(isInitial);
    };

    doRefresh(true);
    const id = window.setInterval(() => doRefresh(false), 15 * 60 * 1000);

    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // C2 FIX: wrap localStorage write in try/catch for QuotaExceededError
  useEffect(() => {
    try {
      window.localStorage.setItem('socialArbPortfolioRows', JSON.stringify(portfolioRows));
    } catch (e) {
      console.warn('localStorage write failed', e);
    }
  }, [portfolioRows]);

  // F3 FIX: don't fetch quotes until health is available
  useEffect(() => {
    if (!health) return;

    const symbols = Array.from(new Set(
      portfolioRows
        .map((r) => r.symbol.trim().toUpperCase())
        .filter((s) => /^[A-Z.]{1,10}$/.test(s))
    ));

    if (!symbols.length) {
      setPortfolioQuotes({});
      return;
    }

    let cancelled = false;
    api.quotes(symbols)
      .then((q) => { if (!cancelled) setPortfolioQuotes(q); })
      .catch(() => { if (!cancelled) setPortfolioQuotes({}); });

    return () => { cancelled = true; };
  }, [portfolioRows, health?.lastRun]);

  // C4 + U1 FIX: polymarket with proper loading/error
  useEffect(() => {
    if (activeTab !== 'polymarket') return;
    setPolyLoading(true);
    setPolyError(null);

    Promise.allSettled([
      api.polyPortfolio(),
      api.polyTrades(50),
      api.polyStats(),
    ]).then(([portfolioRes, tradesRes, statsRes]) => {
      if (portfolioRes.status === 'fulfilled') setPolyPortfolio(portfolioRes.value);
      if (tradesRes.status === 'fulfilled') setPolyTrades(tradesRes.value.trades || []);
      if (statsRes.status === 'fulfilled') setPolyStats(statsRes.value);

      const failed = [portfolioRes, tradesRes, statsRes]
        .filter(r => r.status === 'rejected')
        .map(r => (r as PromiseRejectedResult).reason?.message ?? 'unknown error');
      if (failed.length) setPolyError(`Failed to load: ${failed.join(', ')}`);

      setPolyLoading(false);
    });
  }, [activeTab]);

  // Q2–Q4 FIX: memoize expensive derived values
  const hotSignals = useMemo(() =>
    [...signals]
      .filter(s => s.composite_score > 0)
      .sort((a, b) => b.composite_score - a.composite_score)
      .slice(0, 3),
    [signals]
  );

  const actionCounts = useMemo(() => ({
    BUY:       signals.filter(s => (s.trade_signal?.action ?? 'NO_ACTION') === 'BUY').length,
    SELL:      signals.filter(s => (s.trade_signal?.action ?? 'NO_ACTION') === 'SELL').length,
    WATCH:     signals.filter(s => (s.trade_signal?.action ?? 'NO_ACTION') === 'WATCH').length,
    NO_ACTION: signals.filter(s => (s.trade_signal?.action ?? 'NO_ACTION') === 'NO_ACTION').length,
  }), [signals]);

  // C3 FIX: remove unsafe type assertion; use explicit runtime guards
  const portfolioStats = useMemo(() =>
    portfolioRows.reduce(
      (acc, r) => {
        const symbol = r.symbol.trim().toUpperCase();
        const purchasePrice = Number(r.purchasePrice);
        const quantity = Number(r.quantity);
        const currentPriceRaw = portfolioQuotes[symbol]?.price;
        const currentPrice = typeof currentPriceRaw === 'number' && isFinite(currentPriceRaw)
          ? currentPriceRaw
          : null;

        if (!symbol || !isFinite(purchasePrice) || !isFinite(quantity) || purchasePrice <= 0 || quantity <= 0) {
          return acc;
        }

        acc.totalCost += purchasePrice * quantity;
        if (currentPrice !== null) {
          acc.totalCurrent += currentPrice * quantity;
        }
        return acc;
      },
      { totalCost: 0, totalCurrent: 0 }
    ),
    [portfolioRows, portfolioQuotes]
  );

  const portfolioPnl = portfolioStats.totalCurrent - portfolioStats.totalCost;
  const portfolioPnlPct = portfolioStats.totalCost > 0
    ? (portfolioPnl / portfolioStats.totalCost) * 100
    : 0;

  const lastRun = health?.lastRun
    ? new Date(health.lastRun).toLocaleString()
    : 'Never — run the pipeline first';

  const signalsUpdated = health?.signalsUpdatedAt
    ? new Date(health.signalsUpdatedAt).toLocaleString()
    : 'Unknown';

  const updatePortfolioRow = (idx: number, field: keyof PortfolioRow, value: string) => {
    setPortfolioRows((rows) => rows.map((r, i) => (i === idx ? { ...r, [field]: value } : r)));
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* U4 FIX: background error toast — never replaces page content */}
      {bgError && <Toast message={bgError} onDismiss={() => setBgError(null)} />}

      {/* Header */}
      <header className="border-b border-white/8 bg-slate-900/80 backdrop-blur sticky top-0 z-30">
        <div className="mx-auto flex max-w-[96rem] items-center justify-between px-6 py-4">
          <div>
            <p className="text-xs uppercase tracking-widest text-slate-400">Social Arbitrage</p>
            <h1 className="text-lg font-semibold text-white">Signal Dashboard</h1>
          </div>
          <div className="flex items-center gap-3 text-xs text-slate-500">
            <span className={`h-2 w-2 rounded-full ${health?.dbFile ? 'bg-emerald-400' : 'bg-red-400'}`} />
            <span>DB</span>
            <span className={`h-2 w-2 rounded-full ${health?.signalsFile ? 'bg-emerald-400' : 'bg-red-400'}`} />
            <span>Signals</span>
            <span className="ml-3 text-slate-600">Last run: {lastRun}</span>
            <span className="ml-3 text-slate-600">Signals updated: {signalsUpdated}</span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[96rem] px-6 py-8 space-y-8">
        {/* F8 FIX: loading and error are mutually exclusive */}
        {loading && !error && (
          <p className="text-sm text-slate-400">Loading signals…</p>
        )}

        {!loading && error && (
          <div className="rounded-xl border border-red-500/30 bg-red-950/30 p-5 text-sm text-red-300">
            <strong>Error:</strong> {error}
          </div>
        )}

        {!loading && !error && (
          <>
            <section className="flex items-center gap-2 flex-wrap">
              {(
                [
                  { key: 'signals',    label: 'Signals',          cls: 'cyan'   },
                  { key: 'backtest',   label: 'Backtest',          cls: 'cyan'   },
                  { key: 'strategy',   label: '🧪 Strategy Lab',   cls: 'purple' },
                  { key: 'portfolio',  label: '📊 Portfolio',      cls: 'emerald'},
                  { key: 'polymarket', label: '🎯 Polymarket',     cls: 'yellow' },
                ] as const
              ).map(({ key, label, cls }) => (
                <button
                  key={key}
                  onClick={() => setActiveTab(key)}
                  className={`rounded px-3 py-1.5 text-sm border ${
                    activeTab === key
                      ? `bg-${cls}-900/40 text-${cls}-200 border-${cls}-500/30`
                      : 'bg-slate-900 text-slate-300 border-white/10'
                  }`}
                >
                  {label}
                </button>
              ))}
            </section>

            {/* ── Signals tab ── */}
            {activeTab === 'signals' && (
              <>
                <div className="grid gap-4 sm:grid-cols-4">
                  <StatCard label="Tickers Watched" value={signals.length} sub="active watchlist" />
                  <StatCard label="Positive Signals" value={signals.filter(s => s.composite_score > 0).length} sub="z-score above 0" />
                  <StatCard label="Strong Signals" value={signals.filter(s => s.composite_score >= 1).length} sub="z-score ≥ 1.0" />
                  <StatCard label="Sources Active" value={[...new Set(signals.flatMap(s => s.sources))].length} sub="data providers" />
                </div>

                <section>
                  <details className="rounded-xl border border-white/8 bg-slate-900/70">
                    <summary className="cursor-pointer list-none px-5 py-4 text-sm font-semibold text-slate-200">
                      How Scoring Works (Conviction Score)
                      <span className="ml-2 text-xs font-normal text-slate-500">(click to expand)</span>
                    </summary>
                    <div className="border-t border-white/8 px-5 py-4 text-sm text-slate-300 space-y-3">
                      <div className="space-y-2">
                        <p><span className="text-cyan-300">You:</span> How are you scoring each stock?</p>
                        <p><span className="text-emerald-300">Engine:</span> I score each ticker with a <strong>Conviction Score</strong> (0.00–1.00), combining momentum, sentiment, participation, and crowding risk.</p>
                        <p><span className="text-cyan-300">You:</span> What data do you use?</p>
                        <p><span className="text-emerald-300">Engine:</span> I blend signals from Google Trends, TikTok, StockTwits (volume + bull ratio), Google News (count + sentiment), market data (price returns + RVOL), SEC insider activity, plus Reddit/YouTube when available.</p>
                        <p><span className="text-cyan-300">You:</span> What's the core formula?</p>
                        <p><span className="text-emerald-300">Engine:</span> I reward momentum, acceleration, multi-source agreement, sentiment, and social velocity. I penalize consensus saturation and already-priced moves. Output is <strong>Conviction Score + Phase + Action</strong>.</p>
                        <p><span className="text-cyan-300">You:</span> What do the phases mean?</p>
                        <p><span className="text-emerald-300">Engine:</span> EARLY/ACCELERATING = edge forming; TRANSITION = mixed/uncertain; CROWDED/EXHAUSTING = edge likely closing; DORMANT = no meaningful setup.</p>
                        <p><span className="text-cyan-300">You:</span> How do actions map?</p>
                        <p><span className="text-emerald-300">Engine:</span> BUY = high Conviction Score + EARLY/ACCELERATING + broad confirmation; WATCH = setup forming but incomplete; SELL = crowded/fading or thesis priced in; NO_ACTION = insufficient edge.</p>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-4 text-xs pt-2">
                        <div className="rounded bg-emerald-950/40 border border-emerald-500/20 px-3 py-2">BUY: {actionCounts.BUY}</div>
                        <div className="rounded bg-red-950/40 border border-red-500/20 px-3 py-2">SELL: {actionCounts.SELL}</div>
                        <div className="rounded bg-yellow-950/40 border border-yellow-500/20 px-3 py-2">WATCH: {actionCounts.WATCH}</div>
                        <div className="rounded bg-slate-800/70 border border-slate-600/20 px-3 py-2">NO_ACTION: {actionCounts.NO_ACTION}</div>
                      </div>
                    </div>
                  </details>
                </section>

                {hotSignals.length > 0 && (
                  <section>
                    <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-slate-400">🔥 Top Signals</p>
                    <div className="grid gap-4 sm:grid-cols-3">
                      {hotSignals.map(s => (
                        <HotCard key={s.ticker} signal={s} onSelect={setSelected} />
                      ))}
                    </div>
                  </section>
                )}

                {/* F2 FIX: explicit > 0 check prevents rendering the literal "0" in JSX */}
                {(selectedWatchlist?.selectedDetails?.length ?? 0) > 0 && (
                  <section>
                    <div className="mb-3 flex items-center justify-between">
                      <p className="text-xs font-semibold uppercase tracking-widest text-slate-400">Today's Selected 20 + Why</p>
                      <p className="text-xs text-slate-600">
                        Updated: {selectedWatchlist!.updatedAt ? new Date(selectedWatchlist!.updatedAt).toLocaleString() : 'Unknown'}
                      </p>
                    </div>
                    <div className="overflow-x-auto rounded-xl border border-white/8 bg-slate-900">
                      <table className="w-full text-sm">
                        <thead className="border-b border-white/8">
                          <tr>
                            <th className="px-4 py-2 text-left text-xs uppercase tracking-widest text-slate-400">Ticker</th>
                            <th className="px-4 py-2 text-left text-xs uppercase tracking-widest text-slate-400">Name</th>
                            <th className="px-4 py-2 text-right text-xs uppercase tracking-widest text-slate-400">Liquidity (20d $Vol)</th>
                            <th className="px-4 py-2 text-right text-xs uppercase tracking-widest text-slate-400">Social Velocity</th>
                            <th className="px-4 py-2 text-right text-xs uppercase tracking-widest text-slate-400">Selection Score</th>
                          </tr>
                        </thead>
                        <tbody>
                          {selectedWatchlist!.selectedDetails.map((row) => (
                            <tr key={row.ticker} className="border-b border-white/5 last:border-0">
                              <td className="px-4 py-2 font-mono font-semibold text-white">{row.ticker}</td>
                              <td className="px-4 py-2 text-slate-300">{row.name}</td>
                              <td className="px-4 py-2 text-right tabular-nums text-slate-300">${row.liquidityDollarVol20.toLocaleString()}</td>
                              <td className="px-4 py-2 text-right tabular-nums text-slate-300">{row.socialVelocity.toFixed(3)}</td>
                              <td className="px-4 py-2 text-right tabular-nums text-cyan-300">{row.selectionScore.toFixed(3)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                )}

                <section>
                  <div className="mb-3 flex items-center justify-between">
                    <p className="text-xs font-semibold uppercase tracking-widest text-slate-400">All Tickers</p>
                    <p className="text-xs text-slate-600">Click any row for keyword breakdown →</p>
                  </div>
                  <SignalTable signals={signals} onSelect={setSelected} selected={selected} />
                </section>

                <section className="flex flex-wrap gap-4 text-xs text-slate-500 pb-8">
                  {[
                    { label: '≥ +2.0σ  Strong spike — investigate',  color: 'bg-emerald-400' },
                    { label: '≥ +1.0σ  Above trend — watch closely', color: 'bg-green-400' },
                    { label: '0 → +1.0σ  Mild uptick',               color: 'bg-yellow-400' },
                    { label: '< 0σ  Below baseline',                  color: 'bg-red-400' },
                  ].map(i => (
                    <span key={i.label} className="flex items-center gap-1.5">
                      <span className={`h-2 w-2 rounded-full ${i.color}`} />
                      {i.label}
                    </span>
                  ))}
                </section>
              </>
            )}

            {/* ── Strategy tab ── */}
            {activeTab === 'strategy' && (
              <section>
                <div className="mb-4">
                  <h2 className="text-base font-semibold text-white">🧪 Strategy Lab</h2>
                  <p className="text-xs text-slate-500 mt-1">Buy / Watch / Avoid recommendations ranked by multi-factor conviction score.</p>
                </div>
                <StrategyLab />
              </section>
            )}

            {/* ── Backtest tab ── */}
            {activeTab === 'backtest' && (
              <section className="rounded-xl border border-white/8 bg-slate-900 p-5">
                <h2 className="text-base font-semibold text-white">Backtest (Action/Phase/Conviction)</h2>
                <p className="mt-1 text-xs text-slate-500">
                  Model: {backtest?.model || 'n/a'} · Sample rows: {backtest?.sample_rows ?? 0}
                </p>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="border-b border-white/10">
                      <tr>
                        <th className="px-3 py-2 text-left text-xs uppercase tracking-widest text-slate-400">Horizon</th>
                        <th className="px-3 py-2 text-right text-xs uppercase tracking-widest text-slate-400">Eligible Cases</th>
                        <th className="px-3 py-2 text-right text-xs uppercase tracking-widest text-slate-400">Coverage</th>
                        <th className="px-3 py-2 text-right text-xs uppercase tracking-widest text-slate-400">Buy Precision</th>
                        <th className="px-3 py-2 text-right text-xs uppercase tracking-widest text-slate-400">Sell Precision</th>
                        <th className="px-3 py-2 text-right text-xs uppercase tracking-widest text-slate-400">Overall Precision</th>
                        <th className="px-3 py-2 text-right text-xs uppercase tracking-widest text-slate-400">Avg Fwd % (All)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(backtest?.horizons || []).map((h) => (
                        <tr key={h.horizon_runs} className="border-b border-white/5 last:border-0">
                          <td className="px-3 py-2 text-slate-200">{h.horizon_runs} day(s)</td>
                          <td className="px-3 py-2 text-right tabular-nums text-slate-300">{h.cases}{h.total_rows ? ` / ${h.total_rows}` : ''}</td>
                          <td className="px-3 py-2 text-right tabular-nums text-slate-300">{((h.coverage_pct ?? 0) * 100).toFixed(1)}%</td>
                          <td className="px-3 py-2 text-right tabular-nums text-slate-300">{(h.buy_precision * 100).toFixed(1)}%</td>
                          <td className="px-3 py-2 text-right tabular-nums text-slate-300">{(h.sell_precision * 100).toFixed(1)}%</td>
                          <td className="px-3 py-2 text-right tabular-nums text-cyan-300">{(h.overall_precision * 100).toFixed(1)}%</td>
                          <td className="px-3 py-2 text-right tabular-nums text-slate-300">{h.avg_fwd_return_all_pct.toFixed(3)}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* ── Portfolio tab ── */}
            {activeTab === 'portfolio' && (
              <section className="rounded-xl border border-white/8 bg-slate-900 p-5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-white">Portfolio Tracker</h2>
                    <p className="mt-1 text-xs text-slate-500">Track up to 10 positions. Prices come from the latest market_data close in the pipeline DB.</p>
                  </div>
                  <button
                    onClick={() => setPortfolioRows(DEFAULT_PORTFOLIO_ROWS)}
                    className="rounded border border-white/10 bg-slate-800 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-700"
                  >
                    Reset
                  </button>
                </div>

                <div className="mt-4 grid gap-4 sm:grid-cols-3">
                  <StatCard label="Total Cost Basis" value={`$${portfolioStats.totalCost.toFixed(2)}`} />
                  <StatCard label="Current Value" value={`$${portfolioStats.totalCurrent.toFixed(2)}`} />
                  <StatCard
                    label="P/L"
                    value={`${portfolioPnl >= 0 ? '+' : ''}$${portfolioPnl.toFixed(2)} (${portfolioPnlPct >= 0 ? '+' : ''}${portfolioPnlPct.toFixed(2)}%)`}
                  />
                </div>

                <div className="mt-5 overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="border-b border-white/10">
                      <tr>
                        <th className="px-3 py-2 text-left text-xs uppercase tracking-widest text-slate-400">#</th>
                        <th className="px-3 py-2 text-left text-xs uppercase tracking-widest text-slate-400">Symbol</th>
                        <th className="px-3 py-2 text-right text-xs uppercase tracking-widest text-slate-400">Purchase Price</th>
                        <th className="px-3 py-2 text-right text-xs uppercase tracking-widest text-slate-400">Qty</th>
                        <th className="px-3 py-2 text-right text-xs uppercase tracking-widest text-slate-400">Current Price</th>
                        <th className="px-3 py-2 text-right text-xs uppercase tracking-widest text-slate-400">% From Purchase</th>
                      </tr>
                    </thead>
                    <tbody>
                      {portfolioRows.map((row, idx) => {
                        const symbol = row.symbol.trim().toUpperCase();
                        const purchase = Number(row.purchasePrice);
                        const quote = portfolioQuotes[symbol];
                        const current = quote?.price;
                        const pct = isFinite(purchase) && purchase > 0 && typeof current === 'number' && isFinite(current)
                          ? ((current - purchase) / purchase) * 100
                          : null;
                        return (
                          <tr key={idx} className="border-b border-white/5 last:border-0">
                            <td className="px-3 py-2 text-slate-500">{idx + 1}</td>
                            <td className="px-3 py-2">
                              <input
                                value={row.symbol}
                                onChange={(e) => updatePortfolioRow(idx, 'symbol', e.target.value.toUpperCase())}
                                placeholder="AAPL"
                                className="w-24 rounded border border-white/10 bg-slate-950 px-2 py-1 font-mono text-slate-200"
                                maxLength={10}
                              />
                            </td>
                            <td className="px-3 py-2 text-right">
                              <input
                                value={row.purchasePrice}
                                onChange={(e) => updatePortfolioRow(idx, 'purchasePrice', e.target.value)}
                                placeholder="0.00"
                                className="w-28 rounded border border-white/10 bg-slate-950 px-2 py-1 text-right text-slate-200"
                              />
                            </td>
                            <td className="px-3 py-2 text-right">
                              <input
                                value={row.quantity}
                                onChange={(e) => updatePortfolioRow(idx, 'quantity', e.target.value)}
                                placeholder="0"
                                className="w-24 rounded border border-white/10 bg-slate-950 px-2 py-1 text-right text-slate-200"
                              />
                            </td>
                            <td className="px-3 py-2 text-right tabular-nums text-slate-300">
                              {typeof current === 'number' && isFinite(current) ? `$${current.toFixed(2)}` : '—'}
                            </td>
                            <td className={`px-3 py-2 text-right tabular-nums ${pct == null ? 'text-slate-500' : pct >= 0 ? 'text-emerald-300' : 'text-red-300'}`}>
                              {pct == null ? '—' : `${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%`}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* ── Polymarket tab ── */}
            {activeTab === 'polymarket' && (
              <section className="rounded-xl border border-white/8 bg-slate-900 p-5 space-y-6">
                <div>
                  <h2 className="text-base font-semibold text-white">🎯 Polymarket Paper Trading Autopilot</h2>
                  <p className="mt-1 text-xs text-slate-500">Paper trading only — $10,000 starting capital. Never real money. Strategies: TAIL · BONDING · SPREAD</p>
                </div>

                {/* C4 + U1 FIX: loading and error states */}
                {polyLoading && (
                  <p className="text-sm text-slate-400 animate-pulse">Loading Polymarket data…</p>
                )}
                {!polyLoading && polyError && (
                  <div className="rounded-xl border border-red-500/30 bg-red-950/30 px-4 py-3 text-sm text-red-300">
                    {polyError}
                  </div>
                )}

                {!polyLoading && !polyError && (
                  <>
                    <div className="grid gap-4 sm:grid-cols-4">
                      <StatCard label="Portfolio Value" value={`$${(polyPortfolio?.portfolio_value ?? 10000).toFixed(2)}`} />
                      <StatCard label="Cash Balance" value={`$${(polyPortfolio?.cash_balance ?? 10000).toFixed(2)}`} />
                      <StatCard label="Open Positions" value={String(polyPortfolio?.positions?.length ?? 0)} />
                      <StatCard label="Total P&L" value={`${(polyStats?.total_pnl ?? 0) >= 0 ? '+' : ''}$${(polyStats?.total_pnl ?? 0).toFixed(2)}`} />
                    </div>

                    {polyStats?.strategies && polyStats.strategies.length > 0 && (
                      <div>
                        <h3 className="text-sm font-semibold text-slate-300 mb-2">Strategy Performance</h3>
                        <div className="grid gap-3 sm:grid-cols-3">
                          {polyStats.strategies.map(s => (
                            <div key={s.strategy} className="rounded-xl border border-white/8 bg-slate-800/50 px-4 py-3">
                              <p className="text-xs font-semibold uppercase tracking-widest text-slate-400">{s.strategy}</p>
                              <p className="mt-1 text-lg font-bold text-white">{s.trades} trades</p>
                              <p className={`text-xs ${s.total_pnl >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                                {s.total_pnl >= 0 ? '+' : ''}${s.total_pnl.toFixed(2)} P&L
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {polyTrades.length > 0 && (
                      <div>
                        <h3 className="text-sm font-semibold text-slate-300 mb-2">Recent Trades</h3>
                        <div className="overflow-x-auto rounded-xl border border-white/8">
                          <table className="w-full text-sm">
                            <thead className="border-b border-white/8 bg-slate-800/40">
                              <tr>
                                <th className="px-3 py-2 text-left text-xs uppercase tracking-widest text-slate-400">Time</th>
                                <th className="px-3 py-2 text-left text-xs uppercase tracking-widest text-slate-400">Market</th>
                                <th className="px-3 py-2 text-left text-xs uppercase tracking-widest text-slate-400">Type</th>
                                <th className="px-3 py-2 text-right text-xs uppercase tracking-widest text-slate-400">Qty</th>
                                <th className="px-3 py-2 text-right text-xs uppercase tracking-widest text-slate-400">Price</th>
                                <th className="px-3 py-2 text-right text-xs uppercase tracking-widest text-slate-400">P&L</th>
                              </tr>
                            </thead>
                            <tbody>
                              {polyTrades.map(t => (
                                <tr key={t.id} className="border-b border-white/5 last:border-0">
                                  <td className="px-3 py-2 text-xs text-slate-500">{new Date(t.executed_at).toLocaleString()}</td>
                                  <td className="px-3 py-2 text-slate-300 max-w-[200px] truncate">{t.market_id}</td>
                                  <td className="px-3 py-2">
                                    <span className={`text-xs font-semibold ${t.trade_type === 'BUY' ? 'text-emerald-400' : 'text-red-400'}`}>
                                      {t.trade_type}
                                    </span>
                                  </td>
                                  <td className="px-3 py-2 text-right tabular-nums text-slate-300">{t.quantity}</td>
                                  <td className="px-3 py-2 text-right tabular-nums text-slate-300">${t.price.toFixed(3)}</td>
                                  <td className={`px-3 py-2 text-right tabular-nums ${t.pnl >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                                    {t.pnl >= 0 ? '+' : ''}${t.pnl.toFixed(2)}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}

                    {!polyPortfolio && !polyTrades.length && !polyStats && (
                      <p className="text-sm text-slate-500 py-8 text-center">No Polymarket data available yet. Run the autopilot pipeline to populate this tab.</p>
                    )}
                  </>
                )}
              </section>
            )}
          </>
        )}
      </main>

      <TickerDrawer signal={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
