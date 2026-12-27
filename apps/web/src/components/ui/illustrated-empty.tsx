import type { ReactNode } from 'react';
import { Button } from './button';
import { NavButton } from './nav-button';

export function IllustratedEmpty({
  title,
  description,
  action,
  icon = '◌',
}: {
  title: string;
  description?: string;
  action?:
    { label: string; onClick: () => void } | { label: string; to: string };
  icon?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-4 py-10 text-center">
      <div
        className="mb-3 flex size-14 items-center justify-center rounded-2xl border border-line bg-paper text-2xl text-muted"
        aria-hidden
      >
        {icon}
      </div>
      <p className="text-base font-semibold text-ink">{title}</p>
      {description ? (
        <p className="mt-1 max-w-sm text-sm text-muted">{description}</p>
      ) : null}
      {action && 'onClick' in action ? (
        <Button type="button" className="mt-4" onClick={action.onClick}>
          {action.label}
        </Button>
      ) : action ? (
        <NavButton
          to={action.to}
          className="mt-4 inline-flex min-h-11 items-center rounded-lg bg-accent px-4 text-sm font-semibold text-accent-ink"
        >
          {action.label}
        </NavButton>
      ) : null}
    </div>
  );
}
