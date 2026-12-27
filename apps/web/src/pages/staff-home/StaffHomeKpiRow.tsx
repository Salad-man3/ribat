import { useTranslation } from 'react-i18next';
import type { StaffHomeDashboard } from '@ribat/shared';
import { NavButton } from '../../components/ui/nav-button';
import { Card } from '../../components/ui/form';
import { KpiCard } from '../../components/ui/kpi-card';

export function StaffHomeKpiRow({
  dashboard,
}: {
  dashboard: StaffHomeDashboard;
}) {
  const { t } = useTranslation();

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label={t('stats.activeMembers')}
          value={dashboard.activeMembers}
          href="/staff/members"
        />
        <KpiCard
          label={t('stats.attendanceRate')}
          value={
            dashboard.attendanceRate !== null
              ? `${Math.round(dashboard.attendanceRate * 100)}%`
              : '—'
          }
          trend={
            dashboard.priorAttendanceRate !== null &&
            dashboard.attendanceRate !== null
              ? {
                  delta:
                    dashboard.attendanceRate - dashboard.priorAttendanceRate,
                  label: t('staff.kpiVsPrior'),
                }
              : null
          }
          href="/staff/reports"
        />
        <KpiCard
          label={t('stats.pagesInPeriod')}
          value={dashboard.pagesMemorized}
          href="/staff/reports"
        />
        <KpiCard
          label={t('decisions.title')}
          value={dashboard.decisionsCount}
          href="/staff/decisions"
        />
      </div>

      {dashboard.setupChecklist.some((i) => !i.done) ? (
        <Card title={t('staff.setupTitle')}>
          <ul className="grid gap-2 sm:grid-cols-2">
            {dashboard.setupChecklist
              .filter((i) => !i.done)
              .map((item) => (
                <li key={item.id}>
                  <NavButton
                    to={item.href}
                    className="flex min-h-11 items-center rounded-xl border border-dashed border-line bg-paper/50 px-4 text-sm font-semibold text-accent"
                  >
                    {t(`staff.setup.${item.id}`)}
                  </NavButton>
                </li>
              ))}
          </ul>
        </Card>
      ) : null}
    </>
  );
}
