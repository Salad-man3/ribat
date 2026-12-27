import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NavButton } from '../components/ui/nav-button';
import { StaffHomeFollowUp } from './staff-home/StaffHomeFollowUp';
import { StaffHomeKpiRow } from './staff-home/StaffHomeKpiRow';
import { StaffHomeTodayHalaqat } from './staff-home/StaffHomeTodayHalaqat';
import { StaffHomeTodayOverview } from './staff-home/StaffHomeTodayOverview';
import { StaffHomeWeekSchedule } from './staff-home/StaffHomeWeekSchedule';
import type {
  CourseResponse,
  JoinApplicationResponse,
  StaffDecisionItem,
  StaffHomeDashboard,
  StaffSessionsResponse,
  StaffTodayOverview,
} from '@ribat/shared';
import { apiFetch } from '../api/api-fetch';
import { useMembers } from '../api/members';
import {
  Card,
  ErrorText,
  FilterChips,
  PageHeader,
} from '../components/ui/form';
import { Skeleton } from '../components/ui/skeleton';
import { useActiveMembership } from '../hooks/use-me';
import { addDays, today, weekBoundsSaturdayFirst } from '../lib/domain';

export function StaffHomePage() {
  const { t } = useTranslation();
  const { membership, can } = useActiveMembership();
  const members = useMembers();
  const [periodDays, setPeriodDays] = useState<7 | 30>(7);
  const dashboard = useQuery({
    queryKey: ['staff-home-dashboard', periodDays],
    queryFn: () =>
      apiFetch<StaffHomeDashboard>(
        `/api/v1/staff/home-dashboard?days=${periodDays}`,
      ),
    enabled: can('courses.manage'),
  });
  const thisWeekStart = weekBoundsSaturdayFirst(today()).from;
  const [weekStart, setWeekStart] = useState(thisWeekStart);
  const from = weekStart;
  const to = useMemo(() => addDays(weekStart, 6), [weekStart]);
  const sessions = useQuery({
    queryKey: ['staff-sessions', from, to],
    queryFn: () =>
      apiFetch<StaffSessionsResponse>(`/api/v1/sessions?from=${from}&to=${to}`),
    enabled: can('courses.manage'),
  });
  const courses = useQuery({
    queryKey: ['courses', 'CURRENT'],
    queryFn: () => apiFetch<CourseResponse[]>('/api/v1/courses'),
    enabled: can('courses.manage'),
  });
  const todayOverview = useQuery({
    queryKey: ['staff-today-overview'],
    queryFn: () => apiFetch<StaffTodayOverview>('/api/v1/staff/today-overview'),
    enabled: can('courses.manage'),
  });
  const decisions = useQuery({
    queryKey: ['staff-decisions'],
    queryFn: () => apiFetch<StaffDecisionItem[]>('/api/v1/staff/decisions'),
    enabled: can('memberships.manage'),
  });
  const pendingJoin = useQuery({
    queryKey: ['join-applications', 'PENDING'],
    queryFn: () =>
      apiFetch<JoinApplicationResponse[]>(
        '/api/v1/join-applications?status=PENDING',
      ),
    enabled: can('memberships.manage'),
  });

  const activeCourses =
    courses.data?.filter((c) => c.status === 'ACTIVE').length ?? undefined;
  const memberCount = members.data?.length;
  return (
    <section className="grid gap-6">
      <PageHeader
        chrome
        title={t('staff.homeTitle')}
        subtitle={membership ? t(`roles.${membership.role}`) : undefined}
        actions={
          can('courses.manage') ? (
            <FilterChips
              value={String(periodDays)}
              onChange={(v) => setPeriodDays(Number(v) as 7 | 30)}
              aria-label={t('stats.reportWindow')}
              options={[
                { value: '7', label: t('stats.window7') },
                { value: '30', label: t('stats.window30') },
              ]}
            />
          ) : undefined
        }
      />

      {dashboard.isError ? <ErrorText error={dashboard.error} /> : null}
      {dashboard.isLoading ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
      ) : null}
      {can('courses.manage') && dashboard.data ? (
        <>
          <StaffHomeKpiRow dashboard={dashboard.data} />
          <StaffHomeTodayHalaqat
            dashboard={dashboard.data}
            periodDays={periodDays}
          />
          <StaffHomeFollowUp dashboard={dashboard.data} />
        </>
      ) : null}

      {can('memberships.manage') ? (
        <Card
          title={t('decisions.title')}
          actions={
            <NavButton
              to="/staff/decisions"
              className="text-sm font-semibold text-accent"
            >
              {t('decisions.review')}
            </NavButton>
          }
        >
          <p className="text-sm text-muted">
            {(decisions.data?.length ?? 0) > 0
              ? t('staff.decisionsPending', {
                  count: decisions.data!.length,
                })
              : t('staff.decisionsClear')}
          </p>
        </Card>
      ) : null}

      {can('courses.manage') ? (
        todayOverview.isError ? (
          <p className="text-sm text-danger">{t('errors.INTERNAL_ERROR')}</p>
        ) : (
          <StaffHomeTodayOverview
            todayOverview={todayOverview.data}
            pendingJoin={pendingJoin.data}
            canReviewJoin={can('memberships.manage')}
          />
        )
      ) : null}

      {can('courses.manage') ? (
        <StaffHomeWeekSchedule
          from={from}
          today={today()}
          weekStart={weekStart}
          thisWeekStart={thisWeekStart}
          onWeekStartChange={setWeekStart}
          sessions={sessions.data}
          sessionsError={sessions.isError ? sessions.error : undefined}
        />
      ) : null}

      <div className="flex flex-wrap gap-2">
        <StatChip label={t('staff.activeMembers')} value={memberCount} />
        {can('courses.manage') ? (
          <>
            <StatChip
              label={t('staff.activeTeachers')}
              value={sessions.data?.activeTeacherCount}
            />
            <StatChip label={t('staff.activeCourses')} value={activeCourses} />
            <StatChip
              label={t('staff.sessionsThisWeek')}
              value={sessions.data?.sessions.length}
            />
          </>
        ) : null}
      </div>
    </section>
  );
}

function StatChip({
  label,
  value,
}: {
  label: string;
  value: number | undefined;
}) {
  return (
    <div className="min-w-[8rem] flex-1 rounded-xl border border-line bg-surface px-3 py-2">
      <p className="text-[11px] text-muted">{label}</p>
      <p className="text-xl font-semibold tabular-nums">
        {value === undefined ? '…' : value >= 200 ? '200+' : value}
      </p>
    </div>
  );
}
