import { useTranslation } from 'react-i18next';
import type { StaffSessionsResponse } from '@ribat/shared';
import {
  formatGregorianNumeric,
  formatTimeRange,
  formatTimeRangeShort,
  lobbyWeekDates,
} from '../lib/domain';
import { overlapColumns } from '../lib/calendar-overlap';
import { cn } from '../lib/utils';
import { NavButton } from './ui/nav-button';

type Session = StaffSessionsResponse['sessions'][number];

const iconProps = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  className: 'mt-0.5 size-3.5 shrink-0',
  'aria-hidden': true,
} as const;

function SessionCard({
  session,
  overlaps,
}: {
  session: Session;
  overlaps: boolean;
}) {
  const { t, i18n } = useTranslation();
  const fullTime = formatTimeRange(
    session.startsAt,
    session.endsAt,
    i18n.language,
  );
  const shortTime = formatTimeRangeShort(session.startsAt, session.endsAt);
  return (
    <NavButton
      to={`/staff/courses/${session.courseId}`}
      className="block h-full w-full min-w-0 overflow-hidden rounded-lg border border-line bg-surface text-start shadow-sm transition hover:border-accent hover:shadow-md"
    >
      <span className="flex items-start gap-1.5 bg-accent-soft px-2.5 py-1.5 text-xs font-semibold tabular-nums text-accent-strong @6xl:gap-1 @6xl:px-2 @6xl:text-[11px]">
        <svg {...iconProps}>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        </svg>
        <span className="min-w-0" title={fullTime}>
          <span className="@6xl:hidden">{fullTime}</span>
          <span
            className="hidden whitespace-nowrap tabular-nums @6xl:inline"
            dir="ltr"
          >
            {shortTime}
          </span>
        </span>
      </span>
      <span className="grid gap-1.5 px-2.5 py-2">
        <span
          dir="auto"
          className="text-sm font-semibold leading-snug text-ink [overflow-wrap:anywhere]"
        >
          {session.courseName}
        </span>
        {session.leadTeacherName ? (
          <span className="flex items-start gap-1.5 text-xs leading-snug text-muted">
            <svg {...iconProps}>
              <circle cx="12" cy="8" r="4" />
              <path d="M4 21c0-4 3.6-6 8-6s8 2 8 6" />
            </svg>
            <span dir="auto" className="min-w-0 [overflow-wrap:anywhere]">
              {session.leadTeacherName}
            </span>
          </span>
        ) : null}
        {overlaps ? (
          <span className="border-s-2 border-gold ps-1.5 text-xs text-ink">
            {t('staffCalendar.overlaps')}
          </span>
        ) : null}
      </span>
    </NavButton>
  );
}

/**
 * One week of sessions. Sized by its container, not the screen, because the sidebar takes a
 * variable share: one row per day until seven readable columns fit.
 */
export function WeekSchedule({
  from,
  today,
  sessions,
  markOverlaps = false,
}: {
  from: string;
  today: string;
  sessions: Session[];
  /** Label a session that starts before an earlier one that day has ended. */
  markOverlaps?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div className="@container">
      <ol className="grid grid-cols-1 gap-2 @6xl:grid-cols-7">
        {lobbyWeekDates(from).map(({ weekday, date }) => {
          const items = sessions
            .filter((s) => s.date === date)
            .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
          const columns = markOverlaps ? overlapColumns(items) : null;
          const isToday = date === today;
          return (
            <li
              key={date}
              aria-current={isToday ? 'date' : undefined}
              className={cn(
                'grid min-w-0 grid-cols-1 content-start overflow-hidden rounded-xl border bg-paper @lg:grid-cols-[7rem_minmax(0,1fr)] @6xl:grid-cols-1',
                isToday ? 'border-accent' : 'border-line',
              )}
            >
              <div
                className={cn(
                  'flex items-baseline justify-between gap-2 px-3 py-2 @lg:flex-col @lg:justify-start @lg:gap-0.5 @6xl:items-center',
                  isToday ? 'bg-accent text-accent-ink' : 'bg-line/50 text-ink',
                )}
              >
                <span className="text-sm font-semibold">
                  {t(`schedule.weekdays.${weekday}`)}
                </span>
                <span
                  className={cn(
                    'text-xs tabular-nums',
                    !isToday && 'text-muted',
                  )}
                >
                  {formatGregorianNumeric(date)}
                </span>
              </div>
              {items.length ? (
                <ul className="grid min-w-0 grid-cols-1 gap-2 p-2 @lg:grid-cols-2 @3xl:grid-cols-3 @6xl:grid-cols-1">
                  {items.map((s) => (
                    <li key={s.id} className="min-w-0">
                      <SessionCard
                        session={s}
                        overlaps={(columns?.get(s.id) ?? 0) > 0}
                      />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="self-center px-3 py-2.5 text-xs text-muted @6xl:text-center">
                  {t('staff.weekDayEmpty')}
                </p>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
