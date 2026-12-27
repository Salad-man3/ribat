import { useTranslation } from 'react-i18next';
import type { StaffHomeDashboard } from '@ribat/shared';
import { NavButton } from '../../components/ui/nav-button';
import { Badge, Card } from '../../components/ui/form';
import { MiniBarChart } from '../../components/ui/mini-bar-chart';
import { IllustratedEmpty } from '../../components/ui/illustrated-empty';
import {
  formatGregorianNumeric,
  formatTimeRange,
  weekdayUtc,
} from '../../lib/domain';

export function StaffHomeTodayHalaqat({
  dashboard,
  periodDays,
}: {
  dashboard: StaffHomeDashboard;
  periodDays: 7 | 30;
}) {
  const { t, i18n } = useTranslation();

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title={t('staff.todayHalaqat')}>
        {dashboard.todayHalaqat.length === 0 ? (
          <IllustratedEmpty title={t('staff.todayHalaqatEmpty')} icon="📖" />
        ) : (
          <ul className="grid gap-2">
            {dashboard.todayHalaqat.map((h) => (
              <li key={h.sessionId}>
                <NavButton
                  to={`/staff/courses/${h.courseId}`}
                  className="flex w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-paper/40 px-3 py-2 text-start hover:border-accent/40"
                >
                  <div className="min-w-0">
                    <p className="font-semibold">{h.courseName}</p>
                    <p className="text-xs text-muted">
                      {formatTimeRange(h.startsAt, h.endsAt, i18n.language)}
                    </p>
                  </div>
                  <Badge tone={h.recordingComplete ? 'accent' : 'neutral'}>
                    {h.recordingComplete
                      ? t('staff.recordingComplete')
                      : t('staff.recordingPending', {
                          marked: h.attendanceCount,
                          roster: h.rosterCount,
                        })}
                  </Badge>
                </NavButton>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title={t('staff.attendanceTrend')}>
        <MiniBarChart
          label={t('staff.attendanceTrend')}
          emptyLabel={t('staff.attendanceTrendEmpty')}
          points={dashboard.attendanceTrend.map((p) => ({
            key: p.date,
            label:
              periodDays === 7
                ? t(`schedule.weekdays.${weekdayUtc(p.date)}`)
                : formatGregorianNumeric(p.date),
            value: p.rate,
          }))}
        />
      </Card>
    </div>
  );
}
