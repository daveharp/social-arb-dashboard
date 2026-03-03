import { useEffect, useState } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceLine, Cell,
} from 'recharts';
import { api } from '../api';
import type { Signal, TickerHistory } from '../types';
import { ScoreBadge } from './ScoreBadge';

interface Props {
  signal: Signal | null;
  onClose: () => void;
}

export function TickerDrawer({ signal, onClose }: Props) {
  const [history, setHistory] = useState<TickerHistory | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!signal) return;
    setLoading(true);
    setHistory(null);
    api.ticker(signal.ticker)
      .then(setHistory)
      .catch(() => setHistory(null))
      .finally(() => setLoading(false));
  }, [signal?.ticker]);

  if (!signal) return null;

  // Build keyword bar chart data from the signal
  const kwData = Object.entries(signal.keywords)
    .map(([kw, s]) => ({ name: kw, z: parseFloat(s.zscore.toFixed(2)), current: s.current }))
    .sort((a, b) => b.z - a.z);

  const price = signal.keywords['$price_close']?.current;
  const dayChg = signal.keywords['$price_ret_1d_pct']?.current;

  return (
    <>
      {/* Backdrop */}
      <div className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm" onClick={onClose} />

      {/* Drawer */}
      <div className="fixed inset-y-0 right-0 z-50 flex w-full max-w-2xl flex-col bg-slate-900 shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-white/10 px-6 py-5">
          <div>
            <p className="text-xs uppercase tracking-widest text-slate-400">Ticker Detail</p>
            <h2 className="mt-1 text-2xl font-bold text-white">{signal.ticker}</h2>
            <p className="text-sm text-slate-400">{signal.name}</p>
          </div>
          <div className="flex items-center gap-4">
            {price != null && (
              <div className="text-right">
                <p className="text-lg font-semibold text-white">${price.toFixed(2)}</p>
                {dayChg != null && (
                  <p className={`text-xs ${dayChg >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                    {dayChg >= 0 ? '+' : ''}{dayChg.toFixed(2)}%
                  </p>
                )}
              </div>
            )}
            <ScoreBadge score={signal.composite_score} size="lg" />
            <button
              onClick={onClose}
              className="rounded-full p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
            >
              ✕
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-6 space-y-8">
          {/* Keyword z-score chart */}
          <section>
            <h3 className="mb-3 text-xs font-semibold uppercase tracking-widest text-slate-400">
              Keyword Z-Scores
            </h3>
            {kwData.length > 0 ? (
              <ResponsiveContainer width="100%" height={Math.max(160, kwData.length * 36)}>
                <BarChart data={kwData} layout="vertical" margin={{ left: 8, right: 24, top: 4, bottom: 4 }}>
                  <XAxis type="number" domain={['auto', 'auto']} tick={{ fill: '#94a3b8', fontSize: 11 }} />
                  <YAxis type="category" dataKey="name" width={140} tick={{ fill: '#cbd5e1', fontSize: 12 }} />
                  <Tooltip
                    contentStyle={{ background: '#0f172a', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8 }}
                    labelStyle={{ color: '#e2e8f0' }}
                    formatter={(v: number | undefined) => [v != null ? `${v > 0 ? '+' : ''}${v.toFixed(2)}σ` : '—', 'Z-score']}
                  />
                  <ReferenceLine x={0} stroke="#475569" />
                  <Bar dataKey="z" radius={[0, 4, 4, 0]}>
                    {kwData.map(entry => (
                      <Cell
                        key={entry.name}
                        fill={entry.z >= 2 ? '#10b981' : entry.z >= 1 ? '#22c55e' : entry.z >= 0 ? '#eab308' : '#ef4444'}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <p className="text-sm text-slate-500">No keyword data available</p>
            )}
          </section>

          {/* Keyword detail table */}
          <section>
            <h3 className="mb-3 text-xs font-semibold uppercase tracking-widest text-slate-400">
              Keyword Details
            </h3>
            <div className="overflow-hidden rounded-lg border border-white/8">
              <table className="w-full text-sm">
                <thead className="bg-slate-800/60">
                  <tr>
                    {['Keyword', 'Current', 'Mean', 'Std Dev', 'Z-score'].map(h => (
                      <th key={h} className="px-3 py-2.5 text-left text-xs font-medium uppercase tracking-wide text-slate-400">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {kwData.map(({ name, z }) => {
                    const s = signal.keywords[name];
                    return (
                      <tr key={name} className="border-t border-white/5">
                        <td className="px-3 py-2.5 font-medium text-slate-200">{name}</td>
                        <td className="px-3 py-2.5 tabular-nums text-slate-300">{s.current.toFixed(1)}</td>
                        <td className="px-3 py-2.5 tabular-nums text-slate-400">{s.mean.toFixed(1)}</td>
                        <td className="px-3 py-2.5 tabular-nums text-slate-400">{s.stddev.toFixed(2)}</td>
                        <td className="px-3 py-2.5">
                          <ScoreBadge score={z} size="sm" />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Historical data note */}
          {!loading && history && (
            <section>
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-widest text-slate-400">
                Data Sources
              </h3>
              <div className="flex flex-wrap gap-2">
                {Object.keys(history.sources).map(src => (
                  <div key={src} className="rounded-lg border border-white/8 bg-slate-800/40 px-3 py-2">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{src}</p>
                    <p className="text-sm text-slate-200">{Object.keys(history.sources[src]).length} keywords tracked</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {loading && (
            <p className="text-sm text-slate-500">Loading historical data…</p>
          )}
        </div>
      </div>
    </>
  );
}
