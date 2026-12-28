import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NavButton } from './ui/nav-button';
import type { StaffSearchResult } from '@ribat/shared';
import { apiFetch } from '../api/api-fetch';
import { cn } from '../lib/utils';
import { inputClass } from './ui/form';

export function QuickSearch({ className }: { className?: string }) {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState('');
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
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const trimmed = debounced.trim();
  const showDropdown = trimmed.length >= 2;
  const members = search.data?.members ?? [];
  const courses = search.data?.courses ?? [];
  const hasHits = members.length > 0 || courses.length > 0;

  const clear = () => setQ('');

  return (
    <div className={cn('relative w-full', className)}>
      <input
        ref={inputRef}
        type="search"
        enterKeyHint="search"
        className={inputClass}
        placeholder={t('search.placeholder')}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            clear();
            inputRef.current?.blur();
          }
        }}
        aria-label={t('search.placeholder')}
        aria-expanded={showDropdown && hasHits}
        autoComplete="off"
      />
      {showDropdown && hasHits ? (
        <ul
          className="absolute inset-x-0 top-full z-30 mt-1 max-h-64 overflow-y-auto rounded-lg border border-line bg-surface py-1 text-sm shadow-md"
          onMouseDown={(e) => e.preventDefault()}
        >
          {members.map((m) => (
            <li key={m.id}>
              <NavButton
                to={m.href}
                className="block w-full rounded-lg px-3 py-2 text-start hover:bg-paper"
                onClick={clear}
              >
                {m.name}
              </NavButton>
            </li>
          ))}
          {courses.map((c) => (
            <li key={c.id}>
              <NavButton
                to={c.href}
                className="block w-full rounded-lg px-3 py-2 text-start hover:bg-paper"
                onClick={clear}
              >
                {c.name}
              </NavButton>
            </li>
          ))}
        </ul>
      ) : null}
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