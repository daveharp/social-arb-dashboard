import { useEffect, useState } from 'react';
import { api } from '../api';
import type { StrategyCandidate, StrategyHealth } from '../types';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function RecBadge({ rec }: { rec: string }) {
  const styles: Record<string, string> = {
    buy:   'bg-emerald-900/50 text-emerald-200 border border-emerald-500/30',
    watch: 'bg-yellow-900/50 text-yellow-200 border border-yellow-500/30',
    avoid: 'bg-red-900/50 text-red-300 border border-red-500/30',
  };
  return (
    <span className={`rounded px-2 py-0.5 text-xs font-bold uppercase ${styles[rec] || 'bg-slate-700 text-slate-300'}`}>
      {rec}
    </span>
  );
}

function ConvictionBar({ value }: { value: number }) {
  const pct = Math.min(Math.max(value * 100, 0), 100);
  const color =
    value >= 0.65 ? 'bg-emerald-400' :
    value >= 0.45 ? 'bg-yellow-400' :
                    'bg-red-400';
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-20 rounded-full bg-slate-700 overflow-hidden">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
      </div>
      <span className="text-xs tabular-nums text-slate-400">{value.toFixed(2)}</span>
    </div>
  );
}

function StatCard({ label, value, color }: { label: string; value: string | number; color?: string }) {
  return (
    <div className="rounded-xl border border-white/8 bg-slate-900 px-5 py-4">
      <p className="text-xs font-medium uppercase tracking-widest text-slate-500">{label}</p>
      <p className={`mt-1 text-2xl font-bold ${color || 'text-white'}`}>{value}</p>
    </div>
  );
}

// ─── Detail Panel ─────────────────────────────────────────────────────────────

function DetailPanel({ candidate, onClose }: { candidate: StrategyCandidate; onClose: () => void }) {
  // U2 FIX: scroll lock on body while panel is open
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);

  // U2 FIX: close on Escape key
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [onClose]);

  return (
    <>
      {/* U2 FIX: semi-transparent backdrop — clicking it closes the panel */}
      <div className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="fixed inset-y-0 right-0 z-50 w-full max-w-md border-l border-white/8 bg-slate-900 shadow-2xl overflow-y-auto">
      <div className="sticky top-0 bg-slate-900 border-b border-white/8 px-6 py-4 flex items-center justify-between">
        <div>
          <p className="font-mono text-xl font-bold text-white">{candidate.ticker}</p>
          <p className="text-sm text-slate-400">{candidate.name}</p>
        </div>
        <button
          onClick={onClose}
          className="rounded-lg border border-white/10 px-3 py-1.5 text-sm text-slate-400 hover:text-white hover:border-white/30 transition"
        >
          ✕ Close
        </button>
      </div>

      <div className="px-6 py-5 space-y-6">
        {/* Recommendation + conviction */}
        <div className="rounded-xl border border-white/8 bg-slate-800/60 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-widest text-slate-400">Recommendation</span>
            <RecBadge rec={candidate.recommendation} />
          </div>
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-400">Conviction</span>
            <ConvictionBar value={candidate.conviction} />
          </div>
          {candidate.phase && (
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-400">Phase</span>
              <span className="text-xs text-slate-200 font-medium">{candidate.phase}</span>
            </div>
          )}
          {candidate.action && (
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-400">Signal Action</span>
              <span className="text-xs text-slate-200 font-medium">{candidate.action}</span>
            </div>
          )}
        </div>

        {/* Trade zones */}
        {(candidate.entry_zone || candidate.stop_loss || candidate.target_zone) && (
          <div className="rounded-xl border border-cyan-500/20 bg-cyan-950/20 p-4">
            <p className="text-xs font-semibold uppercase tracking-widest text-cyan-400 mb-3">📍 Trade Zones</p>
            <div className="grid grid-cols-3 gap-3 text-sm">
              <div>
                <p className="text-slate-500 text-xs mb-1">Entry Zone</p>
                <p className="text-cyan-200 font-medium text-xs">{candidate.entry_zone || '—'}</p>
              </div>
              <div>
                <p className="text-slate-500 text-xs mb-1">Stop Loss</p>
                <p className="text-red-300 font-medium text-xs">{candidate.stop_loss || '—'}</p>
              </div>
              <div>
                <p className="text-slate-500 text-xs mb-1">Target Zone</p>
                <p className="text-emerald-300 font-medium text-xs">{candidate.target_zone || '—'}</p>
              </div>
            </div>
            {candidate.time_horizon && (
              <div className="mt-3 pt-3 border-t border-white/8 flex items-center justify-between">
                <p className="text-slate-500 text-xs">Time Horizon</p>
                <p className="text-slate-200 text-xs font-medium">{candidate.time_horizon}</p>
              </div>
            )}
          </div>
        )}

        {/* Rationale */}
        {candidate.rationale && (
          <div className="rounded-xl border border-purple-500/20 bg-purple-950/20 p-4">
            <p className="text-xs font-semibold uppercase tracking-widest text-purple-400 mb-2">💡 Rationale</p>
            <p className="text-sm text-purple-100 leading-relaxed">{candidate.rationale}</p>
          </div>
        )}

        {/* Invalidation */}
        {candidate.invalidation && (
          <div className="rounded-xl border border-orange-500/20 bg-orange-950/20 p-4">
            <p className="text-xs font-semibold uppercase tracking-widest text-orange-400 mb-2">🚫 Invalidation Conditions</p>
            <p className="text-sm text-orange-100 leading-relaxed">{candidate.invalidation}</p>
          </div>
        )}

        {/* Price */}
        <div className="rounded-xl border border-white/8 bg-slate-800/60 p-4">
          <p className="text-xs font-semibold uppercase tracking-widest text-slate-400 mb-3">Market Data</p>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <p className="text-slate-500 text-xs">Price</p>
              <p className="text-white font-medium">{candidate.price != null ? `$${candidate.price.toFixed(2)}` : '—'}</p>
            </div>
            <div>
              <p className="text-slate-500 text-xs">Day Change</p>
              <p className={candidate.day_change_pct != null
                  ? (candidate.day_change_pct >= 0 ? 'text-emerald-400' : 'text-red-400')
                  : 'text-slate-400'
              }>
                {candidate.day_change_pct != null
                  ? `${candidate.day_change_pct >= 0 ? '+' : ''}${candidate.day_change_pct.toFixed(2)}%`
                  : '—'}
              </p>
            </div>
            <div>
              <p className="text-slate-500 text-xs">Confidence</p>
              <p className="text-cyan-300 font-medium">{candidate.confidence != null ? (candidate.confidence * 100).toFixed(0) + '%' : '—'}</p>
            </div>
            <div>
              <p className="text-slate-500 text-xs">Score v3</p>
              <p className="text-cyan-300 font-medium">{candidate.score_v3 != null ? candidate.score_v3.toFixed(3) : '—'}</p>
            </div>
            <div>
              <p className="text-slate-500 text-xs">Composite Z</p>
              <p className="text-slate-200 font-medium">{candidate.composite_score.toFixed(4)}</p>
            </div>
            {candidate.source_health != null && (
              <div>
                <p className="text-slate-500 text-xs">Source Health</p>
                <p className="text-slate-200 font-medium">{(candidate.source_health * 100).toFixed(0)}%</p>
              </div>
            )}
            {candidate.acceleration != null && (
              <div>
                <p className="text-slate-500 text-xs">Acceleration</p>
                <p className={`font-medium ${candidate.acceleration > 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                  {candidate.acceleration >= 0 ? '+' : ''}{candidate.acceleration.toFixed(4)}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Reasons */}
        {candidate.reasons.length > 0 && (
          <div className="rounded-xl border border-emerald-500/20 bg-emerald-950/20 p-4">
            <p className="text-xs font-semibold uppercase tracking-widest text-emerald-400 mb-2">✅ Supporting Factors</p>
            <ul className="space-y-1">
              {candidate.reasons.map((r, i) => (
                <li key={i} className="text-sm text-emerald-200 flex gap-2">
                  <span className="text-emerald-500 mt-0.5">•</span>
                  <span>{r}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Risk factors + risk_notes */}
        {(candidate.risk_factors.length > 0 || candidate.risk_notes) && (
          <div className="rounded-xl border border-red-500/20 bg-red-950/20 p-4">
            <p className="text-xs font-semibold uppercase tracking-widest text-red-400 mb-2">⚠️ Risk Factors</p>
            {candidate.risk_factors.length > 0 && (
              <ul className="space-y-1 mb-2">
                {candidate.risk_factors.map((r, i) => (
                  <li key={i} className="text-sm text-red-200 flex gap-2">
                    <span className="text-red-500 mt-0.5">•</span>
                    <span>{r}</span>
                  </li>
                ))}
              </ul>
            )}
            {candidate.risk_notes && candidate.risk_notes !== 'No notable risk factors detected.' && (
              <p className="text-xs text-red-300/80 mt-2 pt-2 border-t border-red-500/20">{candidate.risk_notes}</p>
            )}
          </div>
        )}

        {/* Sources */}
        {candidate.sources.length > 0 && (
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-slate-400 mb-2">Data Sources</p>
            <div className="flex flex-wrap gap-1.5">
              {candidate.sources.map(s => (
                <span key={s} className="rounded bg-slate-700/70 px-2 py-0.5 text-xs text-slate-300">{s}</span>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
    </>
  );
}

// ─── Candidates Table ─────────────────────────────────────────────────────────

function CandidatesTable({
  candidates,
  onSelect,
  selected,
}: {
  candidates: StrategyCandidate[];
  onSelect: (c: StrategyCandidate) => void;
  selected: StrategyCandidate | null;
}) {
  return (
    <div className="overflow-x-auto rounded-xl border border-white/8 bg-slate-900">
      <table className="w-full text-sm">
        <thead className="border-b border-white/8">
          <tr>
            <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-widest text-slate-400">Ticker</th>
            <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-widest text-slate-400">Company</th>
            <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-widest text-slate-400">Recommendation</th>
            <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-widest text-slate-400">Conviction</th>
            <th className="px-4 py-3 text-right text-xs font-medium uppercase tracking-widest text-slate-400">Phase</th>
            <th className="px-4 py-3 text-right text-xs font-medium uppercase tracking-widest text-slate-400">Score v3</th>
            <th className="px-4 py-3 text-right text-xs font-medium uppercase tracking-widest text-slate-400">Price</th>
            <th className="px-4 py-3 text-right text-xs font-medium uppercase tracking-widest text-slate-400">Day %</th>
            <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-widest text-slate-400">Key Reasons</th>
          </tr>
        </thead>
        <tbody>
          {candidates.map(c => {
            const isSelected = selected?.ticker === c.ticker;
            return (
              <tr
                key={c.ticker}
                onClick={() => onSelect(c)}
                className={`cursor-pointer border-b border-white/5 transition-colors last:border-0 ${isSelected ? 'bg-white/8' : 'hover:bg-white/4'}`}
              >
                <td className="px-4 py-3.5 font-mono font-bold text-white">{c.ticker}</td>
                <td className="px-4 py-3.5 text-slate-300 max-w-[160px] truncate">{c.name}</td>
                <td className="px-4 py-3.5"><RecBadge rec={c.recommendation} /></td>
                <td className="px-4 py-3.5"><ConvictionBar value={c.conviction} /></td>
                <td className="px-4 py-3.5 text-right text-xs text-slate-400">{c.phase || '—'}</td>
                <td className="px-4 py-3.5 text-right tabular-nums text-cyan-300">
                  {c.score_v3 != null ? c.score_v3.toFixed(3) : '—'}
                </td>
                <td className="px-4 py-3.5 text-right tabular-nums text-slate-200">
                  {c.price != null ? `$${c.price.toFixed(2)}` : '—'}
                </td>
                <td className="px-4 py-3.5 text-right tabular-nums">
                  {c.day_change_pct != null ? (
                    <span className={c.day_change_pct >= 0 ? 'text-emerald-400' : 'text-red-400'}>
                      {c.day_change_pct >= 0 ? '+' : ''}{c.day_change_pct.toFixed(2)}%
                    </span>
                  ) : '—'}
                </td>
                <td className="px-4 py-3.5 text-slate-400 text-xs max-w-[220px]">
                  {c.reasons.slice(0, 2).join(' · ') || '—'}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// ─── Evaluate single ticker ───────────────────────────────────────────────────

function EvaluateTicker({ onResult }: { onResult: (c: StrategyCandidate) => void }) {
  const [ticker, setTicker] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const evaluate = async () => {
    const t = ticker.trim().toUpperCase();
    if (!t) return;
    // Q6 FIX: validate ticker format before sending to backend
    if (!/^[A-Z]{1,6}(\.[A-Z]{1,2})?$/.test(t)) {
      setError('Invalid ticker format (e.g. AAPL, BRK.B)');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const result = await api.strategyEvaluate(t);
      onResult(result);
      setTicker('');
    } catch (e: any) {
      setError(e.message || 'Evaluation failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex items-center gap-2">
      <input
        type="text"
        value={ticker}
        onChange={e => setTicker(e.target.value.toUpperCase())}
        onKeyDown={e => e.key === 'Enter' && evaluate()}
        placeholder="Enter ticker…"
        className="rounded-lg border border-white/10 bg-slate-800 px-3 py-1.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500/50 w-36"
      />
      <button
        onClick={evaluate}
        disabled={loading || !ticker.trim()}
        className="rounded-lg border border-cyan-500/30 bg-cyan-900/30 px-3 py-1.5 text-sm text-cyan-200 hover:bg-cyan-900/50 transition disabled:opacity-40"
      >
        {loading ? '…' : 'Evaluate'}
      </button>
      {error && <span className="text-xs text-red-400">{error}</span>}
    </div>
  );
}

// ─── Main StrategyLab component ───────────────────────────────────────────────

export function StrategyLab() {
  const [candidates, setCandidates] = useState<StrategyCandidate[]>([]);
  const [health, setHealth] = useState<StrategyHealth | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'buy' | 'watch' | 'avoid'>('all');
  const [selected, setSelected] = useState<StrategyCandidate | null>(null);

  const load = async (showLoading = false) => {
    if (showLoading) setLoading(true);
    try {
      const [cands, h] = await Promise.all([
        api.strategyCandidates(),
        api.strategyHealth(),
      ]);
      setCandidates(cands);
      setHealth(h);
      setError(null);
    } catch (e: any) {
      setError(e.message || 'Failed to load strategy data');
    } finally {
      if (showLoading) setLoading(false);
    }
  };

  useEffect(() => {
    load(true);
    // F7 FIX: auto-refresh every 15 min to stay in sync with Signals tab
    const id = window.setInterval(() => load(false), 15 * 60 * 1000);
    return () => window.clearInterval(id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const visible = filter === 'all' ? candidates : candidates.filter(c => c.recommendation === filter);

  const filterBtn = (label: string, key: typeof filter, color: string) => (
    <button
      onClick={() => setFilter(key)}
      className={`rounded px-3 py-1.5 text-sm border transition ${
        filter === key ? `${color} border-opacity-50` : 'bg-slate-900 text-slate-300 border-white/10 hover:border-white/20'
      }`}
    >
      {label}
      {health && key !== 'all' && (
        <span className="ml-1.5 text-xs opacity-70">
          ({key === 'buy' ? health.buy_count : key === 'watch' ? health.watch_count : health.avoid_count})
        </span>
      )}
    </button>
  );

  return (
    <div className="space-y-6">
      {/* Stats */}
      {health && (
        <div className="grid gap-4 sm:grid-cols-4">
          <StatCard label="Total Evaluated" value={health.candidate_count} />
          <StatCard label="Buy" value={health.buy_count} color="text-emerald-400" />
          <StatCard label="Watch" value={health.watch_count} color="text-yellow-400" />
          <StatCard label="Avoid" value={health.avoid_count} color="text-red-400" />
        </div>
      )}

      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {filterBtn('All', 'all', 'bg-slate-700 text-white border-white/20')}
          {filterBtn('Buy', 'buy', 'bg-emerald-900/60 text-emerald-200 border-emerald-500/40')}
          {filterBtn('Watch', 'watch', 'bg-yellow-900/60 text-yellow-200 border-yellow-500/40')}
          {filterBtn('Avoid', 'avoid', 'bg-red-900/60 text-red-200 border-red-500/40')}
          {/* F5 FIX: renamed from "Re-evaluate all" — this only reloads the cached list, not re-score */}
          <button
            onClick={() => load(true)}
            disabled={loading}
            className="rounded-lg border border-white/15 bg-slate-800/60 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-700 disabled:opacity-40 transition-colors"
          >
            {loading ? '…' : 'Refresh list'}
          </button>
        </div>
        {/* F4 FIX: upsert evaluated ticker into the candidates list so it's findable */}
        <EvaluateTicker onResult={(c) => {
          setSelected(c);
          setCandidates(prev => {
            const idx = prev.findIndex(x => x.ticker === c.ticker);
            if (idx >= 0) {
              const next = [...prev];
              next[idx] = c;
              return next;
            }
            return [c, ...prev];
          });
        }} />
      </div>

      {/* Info panel */}
      <details className="rounded-xl border border-white/8 bg-slate-900/70">
        <summary className="cursor-pointer list-none px-5 py-3 text-sm font-semibold text-slate-200">
          How Strategy Lab Works
          <span className="ml-2 text-xs font-normal text-slate-500">(click to expand)</span>
        </summary>
        <div className="border-t border-white/8 px-5 py-4 text-sm text-slate-300 space-y-2">
          <p>Strategy Lab re-scores every ticker from <code className="text-xs bg-slate-800 px-1 rounded">latest-signals.json</code> using a multi-factor conviction model:</p>
          <ul className="list-disc list-inside space-y-1 text-slate-400 text-xs ml-2">
            <li><span className="text-slate-300">Base score</span> — v3 conviction score or composite z-score (35%)</li>
            <li><span className="text-slate-300">Phase bonus</span> — EARLY/ACCELERATING phases add conviction (20%)</li>
            <li><span className="text-slate-300">Source agreement</span> — multi-source consensus (15%)</li>
            <li><span className="text-slate-300">Momentum</span> — price/social momentum component (12%)</li>
            <li><span className="text-slate-300">Sentiment</span> — overall sentiment score (8%)</li>
            <li><span className="text-slate-300">Source health</span> — fraction of sources returning data (10%)</li>
            <li><span className="text-slate-300">Penalties</span> — consensus saturation and pricing-in penalties applied</li>
          </ul>
          <p className="text-xs text-slate-500 mt-2">
            <strong className="text-emerald-300">BUY</strong> = conviction ≥ 0.60 + EARLY/ACCELERATING phase &nbsp;·&nbsp;
            <strong className="text-yellow-300">WATCH</strong> = conviction 0.42–0.60 &nbsp;·&nbsp;
            <strong className="text-red-300">AVOID</strong> = conviction &lt; 0.30 or CROWDED/EXHAUSTING phase
          </p>
        </div>
      </details>

      {loading && <p className="text-sm text-slate-400">Loading strategy candidates…</p>}

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-950/30 p-5 text-sm text-red-300">
          <strong>Error:</strong> {error}
        </div>
      )}

      {!loading && !error && (
        <>
          <div className="mb-1 flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-widest text-slate-400">
              {visible.length} candidates {filter !== 'all' && `· filtered: ${filter}`}
            </p>
            <p className="text-xs text-slate-600">Click any row for detail →</p>
          </div>
          <CandidatesTable candidates={visible} onSelect={setSelected} selected={selected} />
        </>
      )}

      {selected && (
        <DetailPanel candidate={selected} onClose={() => setSelected(null)} />
      )}
    </div>
  );
}
