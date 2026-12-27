import type { ReactNode } from 'react';
import { NavButton } from './nav-button';
import { cn } from '../../lib/utils';

export function KpiCard({
  label,
  value,
  trend,
  href,
  className,
}: {
  label: string;
  value: ReactNode;
  trend?: { delta: number; label: string } | null;
  href?: string;
  className?: string;
}) {
  const body = (
    <>
      <p className="text-xs font-medium text-muted">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums tracking-tight">
        {value}
      </p>
      {trend ? (
        <p
          className={cn(
            'mt-1 text-xs font-medium',
            trend.delta >= 0 ? 'text-accent' : 'text-danger',
          )}
        >
          {trend.label}
        </p>
      ) : null}
    </>
  );
  const shell =
    'rounded-xl border border-line bg-surface p-4 shadow-sm transition hover:border-accent/30';
  if (href) {
    return (
      <NavButton to={href} className={cn(shell, 'block text-start', className)}>
        {body}
      </NavButton>
    );
  }
  return <div className={cn(shell, className)}>{body}</div>;
}
