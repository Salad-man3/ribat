import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type {
  ReportCardResponse,
  StatsDashboardResponse,
  StatsTeacherResponse,
} from '@ribat/shared';
import { apiFetch } from '../api/api-fetch';
import { Empty, ErrorText, PageHeader } from '../components/ui/form';
import { useActiveMembership } from '../hooks/use-me';
import {
  ReportCardsPanel,
  StaffReports,
  TeacherReports,
} from './reports/report-panels';

export function ReportsPage() {
  const { t, i18n } = useTranslation();
  const { can, membership } = useActiveMembership();
  const memberId = membership?.memberId;
  const isStaff = can('courses.manage');
  const [reportDays, setReportDays] = useState<7 | 30>(7);
  const [belowRate, setBelowRate] = useState(50);

  const dashboard = useQuery({
    queryKey: ['stats-dashboard', reportDays, belowRate],
    queryFn: () =>
      apiFetch<StatsDashboardResponse>(
        `/api/v1/stats/dashboard?days=${reportDays}&belowRate=${belowRate}`,
      ),
    enabled: isStaff,
  });

  const teacher = useQuery({
    queryKey: ['stats-teacher', memberId],
    queryFn: () =>
      apiFetch<StatsTeacherResponse>(`/api/v1/stats/teachers/${memberId}`),
    enabled: !isStaff && !!memberId,
  });

  const cards = useQuery({
    queryKey: ['report-cards'],
    queryFn: () => apiFetch<ReportCardResponse[]>('/api/v1/report-cards'),
    enabled: isStaff || !!memberId,
  });

  const loading = isStaff ? dashboard.isLoading : teacher.isLoading;
  const error = isStaff ? dashboard.error : teacher.error;

  return (
    <section className="grid gap-6">
      <PageHeader
        chrome
        title={t('stats.title')}
        subtitle={t('stats.staleHint')}
      />

      {loading ? <p className="text-sm text-muted">…</p> : null}
      {error ? <ErrorText error={error} /> : null}

      {isStaff && dashboard.data ? (
        <StaffReports
          data={dashboard.data}
          locale={i18n.language}
          reportDays={reportDays}
          onReportDaysChange={setReportDays}
          belowRate={belowRate}
          onBelowRateChange={setBelowRate}
        />
      ) : null}

      {!isStaff && teacher.data ? (
        <TeacherReports data={teacher.data} locale={i18n.language} />
      ) : null}

      {!isStaff && !memberId && !loading ? (
        <Empty>{t('stats.noTeacherData')}</Empty>
      ) : null}

      {(isStaff || memberId) && cards.data ? (
        <ReportCardsPanel cards={cards.data} staff={isStaff} />
      ) : null}
    </section>
  );
}
