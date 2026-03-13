import { useState } from 'react';
import type { Signal } from '../types';
import { ScoreBadge } from './ScoreBadge';

// U7 FIX: explicit label map — handles snake_case, multi-word, and future source types
const SOURCE_META: Record<string, { label: string; cls: string }> = {
  reddit:        { label: 'Reddit',      cls: 'bg-orange-900/50 text-orange-300' },
  reddit_wsb:    { label: 'Reddit WSB',  cls: 'bg-orange-900/50 text-orange-300' },
  google_trends: { label: 'G-Trends',   cls: 'bg-blue-900/50   text-blue-300'   },
  youtube:       { label: 'YouTube',     cls: 'bg-red-900/50    text-red-300'    },
  tiktok:        { label: 'TikTok',      cls: 'bg-pink-900/50   text-pink-300'   },
  stocktwits:    { label: 'StockTwits',  cls: 'bg-purple-900/50 text-purple-300' },
  sec_filing:    { label: 'SEC Filing',  cls: 'bg-amber-900/50  text-amber-300'  },
  twitter:       { label: 'Twitter',     cls: 'bg-sky-900/50    text-sky-300'    },
  news:          { label: 'News',        cls: 'bg-slate-700     text-slate-300'  },
  insider:       { label: 'Insider',     cls: 'bg-amber-900/50  text-amber-300'  },
};

function SourcePill({ source }: { source: string }) {
  const meta = SOURCE_META[source];
  const label = meta?.label ?? source.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  const cls   = meta?.cls   ?? 'bg-slate-700 text-slate-300';
  return <span className={`rounded px-1.5 py-0.5 text-xs font-medium ${cls}`}>{label}</span>;
}

function ActionBadge({ action }: { action?: string }) {
  const a = action || 'NO_ACTION';
  const cls: Record<string, string> = {
    BUY: 'bg-emerald-900/50 text-emerald-300 border border-emerald-500/30',
    SELL: 'bg-red-900/50 text-red-300 border border-red-500/30',
    WATCH: 'bg-yellow-900/50 text-yellow-300 border border-yellow-500/30',
    NO_ACTION: 'bg-slate-700/60 text-slate-300 border border-slate-500/30',
  };
  return <span className={`rounded px-2 py-0.5 text-xs font-semibold ${cls[a] || cls.NO_ACTION}`}>{a}</span>;
}

function SourceHealthBadge({ value }: { value?: number }) {
  if (value == null) return <span className="text-xs text-slate-500">—</span>;
  const pct = Math.round(value * 100);
  const cls = value >= 0.85
    ? 'bg-emerald-900/50 text-emerald-300 border border-emerald-500/30'
    : value >= 0.65
      ? 'bg-yellow-900/50 text-yellow-300 border border-yellow-500/30'
      : 'bg-rose-900/50 text-rose-300 border border-rose-500/30';
  return <span className={`rounded px-2 py-0.5 text-xs font-semibold ${cls}`} title="Source health = fraction of sources returning meaningful data">{pct}%</span>;
}

function PhaseBadge({ phase }: { phase?: string }) {
  if (!phase) return <span className="text-xs text-slate-500">—</span>;
  const cls: Record<string, string> = {
    EARLY: 'bg-emerald-900/50 text-emerald-300 border border-emerald-500/30',
    ACCELERATING: 'bg-cyan-900/50 text-cyan-300 border border-cyan-500/30',
    CROWDED: 'bg-amber-900/50 text-amber-300 border border-amber-500/30',
    EXHAUSTING: 'bg-rose-900/50 text-rose-300 border border-rose-500/30',
    DORMANT: 'bg-slate-700/60 text-slate-300 border border-slate-500/30',
    TRANSITION: 'bg-indigo-900/50 text-indigo-300 border border-indigo-500/30',
  };
  const hints: Record<string, string> = {
    DORMANT: 'Dormant: low momentum and little acceleration. Trend is not active yet.',
    TRANSITION: 'Transition: mixed signals. Trend may be shifting phase but lacks clear confirmation.',
    EXHAUSTING: 'Exhausting: momentum is fading and/or sentiment is deteriorating. Edge may be closing.',
  };
  const tip = hints[phase] || `Phase: ${phase}`;
  return (
    <div className="flex items-center gap-2">
      <span title={tip} className={`rounded px-2 py-0.5 text-xs font-semibold cursor-help ${cls[phase] || cls.TRANSITION}`}>{phase}</span>
    </div>
  );
}

function ZBar({ value }: { value: number }) {
  // Map -3…3 to 0…100% width; midpoint at 50%
  const pct = Math.min(Math.max(((value + 3) / 6) * 100, 0), 100);
  const color = value >= 2 ? 'bg-emerald-400' : value >= 1 ? 'bg-green-400' : value >= 0 ? 'bg-yellow-400' : 'bg-red-400';
  return (
    <div className="relative h-1.5 w-24 rounded-full bg-slate-700">
      <div className="absolute left-1/2 top-0 h-full w-px bg-slate-500" />
      {/* F1 FIX: render a visible 2px tick at zero so value=0 isn't invisible */}
      {value === 0
        ? <div className="absolute left-1/2 top-0 h-full w-0.5 -translate-x-1/2 bg-yellow-400 rounded-full" />
        : value > 0
          ? <div className={`absolute top-0 h-full rounded-full ${color}`} style={{ left: '50%', width: `${pct - 50}%` }} />
          : <div className={`absolute top-0 h-full rounded-full ${color}`} style={{ left: `${pct}%`, width: `${50 - pct}%` }} />
      }
    </div>
  );
}

type SortKey = 'ticker' | 'composite_score' | 'price' | 'chg';

interface Props {
  signals: Signal[];
  onSelect: (s: Signal) => void;
  selected: Signal | null;
}

export function SignalTable({ signals, onSelect, selected }: Props) {
  const [sort, setSort] = useState<SortKey>('composite_score');
  const [asc, setAsc]   = useState(false);

  // F6 FIX: nulls always sort to the bottom regardless of direction
  function sortNullLast(a: number | undefined, b: number | undefined, dir: number): number {
    if (a == null && b == null) return 0;
    if (a == null) return 1;   // null always last
    if (b == null) return -1;  // null always last
    return dir * (a - b);
  }

  const sorted = [...signals].sort((a, b) => {
    const dir = asc ? 1 : -1;
    if (sort === 'ticker') return dir * a.ticker.localeCompare(b.ticker);
    if (sort === 'price') {
      return sortNullLast(a.keywords['$price_close']?.current, b.keywords['$price_close']?.current, dir);
    }
    if (sort === 'chg') {
      return sortNullLast(a.keywords['$price_ret_1d_pct']?.current, b.keywords['$price_ret_1d_pct']?.current, dir);
    }
    return dir * (a.composite_score - b.composite_score);
  });

  function toggle(key: SortKey) {
    if (sort === key) setAsc(p => !p);
    else { setSort(key); setAsc(false); }
  }

  const Th = ({ label, k }: { label: string; k?: SortKey }) => (
    <th
      onClick={k ? () => toggle(k) : undefined}
      className={`px-4 py-3 text-left text-xs font-medium uppercase tracking-widest text-slate-400 ${k ? 'cursor-pointer select-none hover:text-white' : ''}`}
    >
      {label}{k && sort === k ? (asc ? ' ↑' : ' ↓') : ''}
    </th>
  );

  return (
    <div className="overflow-x-auto rounded-xl border border-white/8 bg-slate-900">
      <table className="w-full text-sm">
        <thead className="border-b border-white/8">
          <tr>
            <Th label="Ticker"      k="ticker" />
            <Th label="Company" />
            <Th label="Signal"      k="composite_score" />
            <Th label="Action" />
            <Th label="Phase" />
            <Th label="Conviction Score" />
            <Th label="Source Health" />
            <Th label="Price"       k="price" />
            <Th label="Day %"       k="chg" />
            <Th label="Trend" />
            <Th label="Top keyword" />
            <Th label="Sources" />
          </tr>
        </thead>
        <tbody>
          {sorted.map(sig => {
            const topKw = Object.entries(sig.keywords).sort((a, b) => b[1].zscore - a[1].zscore)[0];
            const isSelected = selected?.ticker === sig.ticker;
            const price = sig.keywords['$price_close']?.current;
            const chg = sig.keywords['$price_ret_1d_pct']?.current;
            return (
              <tr
                key={sig.ticker}
                onClick={() => onSelect(sig)}
                className={`cursor-pointer border-b border-white/5 transition-colors last:border-0
                  ${isSelected ? 'bg-white/8' : 'hover:bg-white/4'}`}
              >
                <td className="px-4 py-3.5 font-mono font-bold text-white">{sig.ticker}</td>
                <td className="px-4 py-3.5 text-slate-300">{sig.name}</td>
                <td className="px-4 py-3.5">
                  <ScoreBadge score={sig.composite_score} />
                </td>
                <td className="px-4 py-3.5">
                  <ActionBadge action={sig.trade_signal?.action} />
                </td>
                <td className="px-4 py-3.5">
                  <PhaseBadge phase={sig.trade_signal?.phase} />
                </td>
                <td className="px-4 py-3.5 tabular-nums text-cyan-300 font-medium">
                  {sig.trade_signal?.score_v3 != null ? sig.trade_signal.score_v3.toFixed(2) : '—'}
                </td>
                <td className="px-4 py-3.5">
                  <SourceHealthBadge value={sig.trade_signal?.components?.source_health} />
                </td>
                <td className="px-4 py-3.5 tabular-nums text-slate-200">
                  {price != null ? `$${price.toFixed(2)}` : '—'}
                </td>
                <td className="px-4 py-3.5 tabular-nums">
                  {chg != null ? (
                    <span className={chg >= 0 ? 'text-emerald-400' : 'text-red-400'}>
                      {chg >= 0 ? '+' : ''}{chg.toFixed(2)}%
                    </span>
                  ) : '—'}
                </td>
                <td className="px-4 py-3.5">
                  <ZBar value={sig.composite_score} />
                </td>
                <td className="px-4 py-3.5 text-slate-400">
                  {topKw ? (
                    <span>
                      <span className="text-slate-200">{topKw[0]}</span>
                      <span className="ml-2 text-xs text-slate-500">{topKw[1].zscore.toFixed(2)}σ</span>
                    </span>
                  ) : '—'}
                </td>
                <td className="px-4 py-3.5">
                  <div className="flex flex-wrap gap-1">
                    {sig.sources.map(s => <SourcePill key={s} source={s} />)}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
