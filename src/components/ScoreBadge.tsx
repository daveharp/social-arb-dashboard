interface Props { score: number; size?: 'sm' | 'md' | 'lg' }

export function ScoreBadge({ score, size = 'md' }: Props) {
  const color =
    score >= 2   ? 'bg-emerald-500/20 text-emerald-300 ring-emerald-500/40' :
    score >= 1   ? 'bg-green-500/20  text-green-300  ring-green-500/40' :
    score >= 0   ? 'bg-yellow-500/20 text-yellow-300 ring-yellow-500/40' :
    score >= -1  ? 'bg-orange-500/20 text-orange-300 ring-orange-500/40' :
                   'bg-red-500/20    text-red-300    ring-red-500/40';

  const sz =
    size === 'lg' ? 'text-2xl font-bold px-3 py-1' :
    size === 'sm' ? 'text-xs px-2 py-0.5' :
                    'text-sm font-semibold px-2.5 py-1';

  return (
    <span className={`inline-flex items-center rounded-full ring-1 ${color} ${sz} tabular-nums`}>
      {score >= 0 ? '+' : ''}{score.toFixed(2)}σ
    </span>
  );
}
