import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { StaffDecisionItem } from '@ribat/shared';
import { apiFetch } from '../api/api-fetch';
import { NavButton } from '../components/ui/nav-button';
import { Card, Empty, PageHeader } from '../components/ui/form';

export function StaffDecisionsPage() {
  const { t } = useTranslation();
  const decisions = useQuery({
    queryKey: ['staff-decisions'],
    queryFn: () => apiFetch<StaffDecisionItem[]>('/api/v1/staff/decisions'),
  });

  return (
    <section className="grid gap-6">
      <PageHeader
        title={t('decisions.title')}
        subtitle={t('decisions.subtitle')}
      />
      <Card>
        {decisions.data?.length ? (
          <ul className="grid gap-2">
            {decisions.data.map((row) => (
              <li
                key={`${row.kind}-${row.id}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line px-3 py-2"
              >
                <div>
                  <p className="text-xs font-semibold uppercase text-muted">
                    {t(`decisions.kind.${row.kind}`)}
                  </p>
                  <p className="text-sm font-medium">{row.title}</p>
                </div>
                <NavButton
                  to={linkFor(row)}
                  className="min-h-9 rounded-lg bg-accent px-3 text-sm font-semibold text-accent-ink"
                >
                  {t('decisions.review')}
                </NavButton>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>{t('decisions.empty')}</Empty>
        )}
      </Card>
    </section>
  );
}

function linkFor(row: StaffDecisionItem) {
  switch (row.kind) {
    case 'JOIN':
      return '/staff/members/accounts';
    case 'EXCUSE':
      return '/staff/excuses';
    case 'STORE':
      return '/staff/motivation';
    default:
      return '/staff';
  }
}
