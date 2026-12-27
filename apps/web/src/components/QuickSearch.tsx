import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NavButton } from './ui/nav-button';
import type { StaffSearchResult } from '@ribat/shared';
import { apiFetch } from '../api/api-fetch';
import { cn } from '../lib/utils';

export function QuickSearch({ className }: { className?: string }) {
  const { t } = useTranslation();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const debounced = useDebounce(q, 250);

  const search = useQuery({
    queryKey: ['staff-search', debounced],
    queryFn: () =>
      apiFetch<StaffSearchResult>(
        `/api/v1/staff/search?q=${encodeURIComponent(debounced)}`,
      ),
    enabled: debounced.trim().length >= 2,
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (!open) {
    return (
      <button
        type="button"
        className={cn(
          'flex min-h-9 w-full max-w-md items-center justify-between rounded-lg border border-line bg-surface px-3 text-sm text-muted',
          className,
        )}
        onClick={() => setOpen(true)}
      >
        <span>{t('search.placeholder')}</span>
        <span className="text-xs opacity-70">Ctrl+K</span>
      </button>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-ink/30 p-4 pt-[12vh]"
      role="dialog"
      aria-modal
    >
      <div className="w-full max-w-lg rounded-xl border border-line bg-surface p-3 shadow-lg">
        <input
          autoFocus
          className="w-full rounded-lg border border-line px-3 py-2 text-sm"
          placeholder={t('search.placeholder')}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <ul className="mt-2 max-h-64 overflow-y-auto text-sm">
          {search.data?.members.map((m) => (
            <li key={m.id}>
              <NavButton
                to={m.href}
                className="block w-full rounded-lg px-2 py-2 text-start hover:bg-paper"
                onClick={() => setOpen(false)}
              >
                {m.name}
              </NavButton>
            </li>
          ))}
          {search.data?.courses.map((c) => (
            <li key={c.id}>
              <NavButton
                to={c.href}
                className="block w-full rounded-lg px-2 py-2 text-start hover:bg-paper"
                onClick={() => setOpen(false)}
              >
                {c.name}
              </NavButton>
            </li>
          ))}
        </ul>
        <button
          type="button"
          className="mt-2 text-xs text-muted"
          onClick={() => setOpen(false)}
        >
          {t('search.close')}
        </button>
      </div>
    </div>
  );
}

function useDebounce(value: string, ms: number) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}
