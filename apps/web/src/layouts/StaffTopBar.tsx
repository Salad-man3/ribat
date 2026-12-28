import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { ProgramResponse, StaffDecisionItem } from '@ribat/shared';
import { apiFetch } from '../api/api-fetch';
import { QuickSearch } from '../components/QuickSearch';
import { NavButton } from '../components/ui/nav-button';
import { useActiveMembership } from '../hooks/use-me';
import { useProgramFilter } from '../hooks/use-program-filter';
import { cn } from '../lib/utils';

export function StaffTopBar({ unread }: { unread: number }) {
  const { t } = useTranslation();
  const { can } = useActiveMembership();
  const { programId, setProgramId } = useProgramFilter();
  const programs = useQuery({
    queryKey: ['programs'],
    queryFn: () => apiFetch<ProgramResponse[]>('/api/v1/programs'),
    enabled: can('courses.manage'),
  });
  const decisions = useQuery({
    queryKey: ['staff-decisions'],
    queryFn: () => apiFetch<StaffDecisionItem[]>('/api/v1/staff/decisions'),
    enabled: can('memberships.manage'),
  });
  const pending = decisions.data?.length ?? 0;
  const activePrograms = (programs.data ?? []).filter((p) => !p.archivedAt);

  return (
    <header className="sticky top-0 z-20 hidden min-h-[3.5rem] overflow-visible border-b border-line bg-surface/95 px-6 py-3 backdrop-blur md:flex md:items-center md:gap-4">
      {can('courses.manage') && activePrograms.length > 0 ? (
        <label className="grid shrink-0 gap-0.5 text-[11px] font-medium text-muted">
          <span className="sr-only">{t('courses.tab.programs')}</span>
          <select
            className="min-h-10 max-w-[11rem] rounded-lg border border-line bg-surface px-2 text-sm text-ink"
            value={programId ?? ''}
            onChange={(e) =>
              setProgramId(e.target.value ? e.target.value : null)
            }
          >
            <option value="">{t('staff.allPrograms')}</option>
            {activePrograms.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <div className="min-w-0 flex-1 max-w-xl">
        <QuickSearch />
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {can('memberships.manage') ? (
          <NavButton
            to="/staff/decisions"
            className={cn(
              'relative min-h-10 rounded-lg px-3 text-sm font-semibold',
              pending > 0
                ? 'bg-accent-soft text-accent'
                : 'text-muted hover:bg-paper',
            )}
          >
            {t('nav.decisions')}
            {pending > 0 ? (
              <span className="ms-1.5 rounded-full bg-accent px-1.5 text-xs text-accent-ink">
                {pending}
              </span>
            ) : null}
          </NavButton>
        ) : null}
        <NavButton
          to="/notifications"
          className="relative min-h-10 rounded-lg px-3 text-sm font-semibold text-muted hover:bg-paper"
        >
          {t('nav.notifications')}
          {unread > 0 ? (
            <span className="absolute -top-0.5 end-0 size-2 rounded-full bg-danger" />
          ) : null}
        </NavButton>
      </div>
    </header>
  );
}
