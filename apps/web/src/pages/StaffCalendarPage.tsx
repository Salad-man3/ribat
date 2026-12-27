import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { StaffSessionsResponse } from '@ribat/shared';
import { apiFetch } from '../api/api-fetch';
import { WeekSchedule } from '../components/WeekSchedule';
import {
  Card,
  ErrorText,
  Field,
  PageHeader,
  inputClass,
} from '../components/ui/form';
import { Skeleton } from '../components/ui/skeleton';
import { addDays, weekBoundsSaturdayFirst, today } from '../lib/domain';

export function StaffCalendarPage() {
  const { t } = useTranslation();
  const bounds = weekBoundsSaturdayFirst(today());
  const [from, setFrom] = useState(bounds.from);
  const to = addDays(from, 6);
  const [courseFilter, setCourseFilter] = useState('');
  const courses = useQuery({
    queryKey: ['courses', 'CURRENT'],
    queryFn: () => apiFetch<{ id: string; name: string }[]>('/api/v1/courses'),
  });
  const sessions = useQuery({
    queryKey: ['staff-sessions', from, to],
    queryFn: () =>
      apiFetch<StaffSessionsResponse>(`/api/v1/sessions?from=${from}&to=${to}`),
  });

  const rows = useMemo(() => {
    const list = sessions.data?.sessions ?? [];
    return courseFilter
      ? list.filter((s) => s.courseId === courseFilter)
      : list;
  }, [sessions.data, courseFilter]);

  return (
    <section className="grid gap-6">
      <PageHeader
        chrome
        title={t('staffCalendar.title')}
        subtitle={t('staffCalendar.subtitle')}
      />
      <div className="flex flex-wrap gap-3">
        <Field label={t('staff.weekThis')} className="text-sm">
          <input
            type="date"
            className={inputClass}
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </Field>
        <Field
          label={t('staffCalendar.filterHalaqa')}
          className="min-w-[12rem] text-sm"
        >
          <select
            className={inputClass}
            value={courseFilter}
            onChange={(e) => setCourseFilter(e.target.value)}
          >
            <option value="">{t('staffCalendar.allSessions')}</option>
            {courses.data?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Card>
        {sessions.isError ? (
          <ErrorText error={sessions.error} />
        ) : sessions.data ? (
          <WeekSchedule
            from={from}
            today={today()}
            sessions={rows}
            markOverlaps
          />
        ) : (
          <Skeleton className="h-64" />
        )}
      </Card>
    </section>
  );
}
