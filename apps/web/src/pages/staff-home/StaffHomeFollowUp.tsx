import { useTranslation } from 'react-i18next';
import type { StaffHomeDashboard } from '@ribat/shared';
import { MemberNameLink } from '../../components/MemberNameLink';
import { NavButton } from '../../components/ui/nav-button';
import { Card } from '../../components/ui/form';

export function StaffHomeFollowUp({
  dashboard,
}: {
  dashboard: StaffHomeDashboard;
}) {
  const { t } = useTranslation();

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card
        title={t('staff.followUp')}
        actions={
          <NavButton
            to="/staff/reports"
            className="text-sm font-semibold text-accent"
          >
            {t('nav.reports')}
          </NavButton>
        }
      >
        {dashboard.fallingBehind.length === 0 ? (
          <p className="text-sm text-muted">{t('staff.followUpClear')}</p>
        ) : (
          <ul className="grid gap-1 text-sm">
            {dashboard.fallingBehind.map((row) => (
              <li key={row.memberId}>
                <MemberNameLink memberId={row.memberId}>
                  {row.memberName}
                </MemberNameLink>
                <span className="text-muted">
                  {' · '}
                  {Math.round(row.attendanceRate * 100)}%
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card
        title={t('motivation.tabLeaderboard')}
        actions={
          <NavButton
            to="/staff/motivation"
            className="text-sm font-semibold text-accent"
          >
            {t('nav.motivation')}
          </NavButton>
        }
      >
        {dashboard.topMembers.length === 0 ? (
          <p className="text-sm text-muted">{t('staff.leaderboardEmpty')}</p>
        ) : (
          <ol className="grid gap-1 text-sm">
            {dashboard.topMembers.map((row, i) => (
              <li key={row.memberId} className="flex gap-2">
                <span className="w-5 font-semibold tabular-nums text-muted">
                  {i + 1}.
                </span>
                <MemberNameLink memberId={row.memberId}>
                  {row.memberName}
                </MemberNameLink>
                <span className="ms-auto tabular-nums text-muted">
                  {row.pagesMemorized}
                </span>
              </li>
            ))}
          </ol>
        )}
      </Card>
    </div>
  );
}
