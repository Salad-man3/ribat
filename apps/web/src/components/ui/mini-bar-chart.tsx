import { cn } from '../../lib/utils';

/** Bars for rates between 0 and 1, on a fixed 0–100% scale. `null` means nothing was recorded. */
export function MiniBarChart({
  points,
  label,
  emptyLabel,
}: {
  points: { key: string; label: string; value: number | null }[];
  label: string;
  emptyLabel: string;
}) {
  if (points.every((p) => p.value === null)) {
    return <p className="text-sm text-muted">{emptyLabel}</p>;
  }
  // Text under every bar only fits a week; longer periods label the ends.
  const dense = points.length > 10;
  const percent = (v: number | null) =>
    v === null ? '—' : `${Math.round(v * 100)}%`;
  return (
    <div
      role="img"
      aria-label={`${label}: ${points.map((p) => `${p.label} ${percent(p.value)}`).join(', ')}`}
    >
      <div className={cn('flex h-40', dense ? 'gap-0.5' : 'gap-2')}>
        {points.map((p) => (
          <div
            key={p.key}
            title={`${p.label}: ${percent(p.value)}`}
            className="flex h-full min-w-0 flex-1 flex-col text-center text-[11px] tabular-nums"
          >
            {!dense ? (
              <span className="font-semibold text-ink">{percent(p.value)}</span>
            ) : null}
            <div className="flex min-h-0 flex-1 items-end rounded-md bg-paper">
              <div
                className="w-full rounded-md bg-accent"
                style={{ height: `${(p.value ?? 0) * 100}%` }}
              />
            </div>
            {!dense ? (
              <span className="mt-1 truncate text-muted">{p.label}</span>
            ) : null}
          </div>
        ))}
      </div>
      {dense ? (
        <div className="mt-1 flex justify-between text-[11px] tabular-nums text-muted">
          <span>{points[0]!.label}</span>
          <span>{points.at(-1)!.label}</span>
        </div>
      ) : null}
    </div>
  );
}
