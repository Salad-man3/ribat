import type { ReactNode } from 'react';
import { cn } from '../../lib/utils';

export type RecordTab<T extends string> = { id: T; label: string };

export function RecordTabs<T extends string>({
  tabs,
  active,
  onChange,
}: {
  tabs: RecordTab<T>[];
  active: T;
  onChange: (id: T) => void;
}) {
  return (
    <div
      className="flex flex-wrap gap-1 border-b border-line pb-1"
      role="tablist"
    >
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={active === tab.id}
          className={cn(
            'min-h-9 rounded-lg px-3 text-sm font-medium transition',
            active === tab.id
              ? 'bg-accent-soft text-accent-strong'
              : 'text-muted hover:bg-paper',
          )}
          onClick={() => onChange(tab.id)}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}

export function RecordTabPanel({
  children,
  hidden,
}: {
  children: ReactNode;
  hidden?: boolean;
}) {
  if (hidden) return null;
  return <p className="mt-4">{children}</p>;
}
