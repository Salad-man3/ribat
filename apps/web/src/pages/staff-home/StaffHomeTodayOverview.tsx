import { useTranslation } from 'react-i18next';
import type {
  JoinApplicationResponse,
  StaffTodayOverview,
} from '@ribat/shared';
import { NavButton } from '../../components/ui/nav-button';
import { Card } from '../../components/ui/form';
import { Skeleton } from '../../components/ui/skeleton';
import { TodayLane } from './TodayLane';

export function StaffHomeTodayOverview({
  todayOverview,
  pendingJoin,
  canReviewJoin,
}: {
  todayOverview: StaffTodayOverview | undefined;
  pendingJoin: JoinApplicationResponse[] | undefined;
  canReviewJoin: boolean;
}) {
  const { t } = useTranslation();

  return (
    <Card title={t('staff.todayTitle')}>
      {!todayOverview ? (
        <Skeleton className="h-32" />
      ) : (
        <div className="grid gap-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <TodayLane
              title={t('staff.todayAbsences', {
                count: todayOverview.absenceCount,
              })}
              empty={t('staff.todayAbsencesEmpty')}
              rows={todayOverview.absences.slice(0, 8).map((row, i) => ({
                key: `${row.memberId}-${i}`,
                memberId: row.memberId,
                name: row.memberName,
                detail: row.courseName,
              }))}
            />
            <TodayLane
              title={t('staff.todayMemorization', {
                count: todayOverview.memorizationLogCount,
              })}
              empty={t('staff.todayMemorizationEmpty')}
              rows={todayOverview.memorizationLogs
                .slice(0, 8)
                .map((row, i) => ({
                  key: `${row.memberId}-${i}`,
                  memberId: row.memberId,
                  name: row.memberName,
                  detail: row.courseName,
                  badge: t('staff.todayPages', {
                    from: row.pageFrom,
                    to: row.pageTo,
                  }),
                }))}
            />
          </div>
          {canReviewJoin && (pendingJoin?.length ?? 0) > 0 ? (
            <NavButton
              to="/staff/members/accounts"
              className="min-h-11 rounded-xl bg-accent px-4 py-2 text-center text-sm font-semibold text-accent-ink"
            >
              {t('staff.reviewJoinApplications', {
                count: pendingJoin!.length,
              })}
            </NavButton>
          ) : null}
        </div>
      )}
    </Card>
  );
}
