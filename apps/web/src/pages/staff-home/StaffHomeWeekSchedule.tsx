import { useTranslation } from 'react-i18next';
import type { StaffSessionsResponse } from '@ribat/shared';
import { NavButton } from '../../components/ui/nav-button';
import { Button } from '../../components/ui/button';
import { Card, ErrorText } from '../../components/ui/form';
import { Skeleton } from '../../components/ui/skeleton';
import { WeekSchedule } from '../../components/WeekSchedule';
import { addDays } from '../../lib/domain';

export function StaffHomeWeekSchedule({
  from,
  today,
  weekStart,
  thisWeekStart,
  onWeekStartChange,
  sessions,
  sessionsError,
}: {
  from: string;
  today: string;
  weekStart: string;
  thisWeekStart: string;
  onWeekStartChange: (next: string) => void;
  sessions: StaffSessionsResponse | undefined;
  sessionsError: unknown;
}) {
  const { t } = useTranslation();
  const onThisWeek = weekStart === thisWeekStart;

  return (
    <Card
      title={t('staff.weekSchedule')}
      actions={
        <div className="flex flex-wrap items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            className="min-h-8 px-2 text-xs"
            onClick={() => onWeekStartChange(addDays(weekStart, -7))}
          >
            {t('staff.weekPrev')}
          </Button>
          {!onThisWeek ? (
            <Button
              type="button"
              variant="ghost"
              className="min-h-8 px-2 text-xs font-semibold text-accent"
              onClick={() => onWeekStartChange(thisWeekStart)}
            >
              {t('staff.weekThis')}
            </Button>
          ) : null}
          <Button
            type="button"
            variant="ghost"
            className="min-h-8 px-2 text-xs"
            onClick={() => onWeekStartChange(addDays(weekStart, 7))}
          >
            {t('staff.weekNext')}
          </Button>
          <NavButton
            to="/staff/placement"
            className="min-h-8 rounded-lg px-2 text-xs font-semibold text-accent"
          >
            {t('placement.title')}
          </NavButton>
        </div>
      }
    >
      {sessionsError ? (
        <ErrorText error={sessionsError} />
      ) : sessions ? (
        <WeekSchedule from={from} today={today} sessions={sessions.sessions} />
      ) : (
        <Skeleton className="h-64" />
      )}
    </Card>
  );
}
