import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { apiFetch } from '../api/api-fetch';
import { Empty } from './ui/form';

type PlanTarget = {
  planId: string;
  materialId: string;
  pagesPerSession: number;
  nextTargetPage: number;
  onTrack: boolean;
} | null;

export function MemberMemorizationPlan({ memberId }: { memberId: string }) {
  const { t } = useTranslation();
  const plan = useQuery({
    queryKey: ['memorization-plan', memberId],
    queryFn: () =>
      apiFetch<PlanTarget>(`/api/v1/members/${memberId}/memorization-plan`),
  });
  if (plan.isLoading) return <p className="text-sm text-muted">…</p>;
  if (!plan.data) return <Empty>{t('plans.empty')}</Empty>;
  return (
    <dl className="grid gap-2 text-sm">
      <div className="flex justify-between gap-2">
        <dt className="text-muted">{t('plans.pagesPerSession')}</dt>
        <dd dir="ltr">{plan.data.pagesPerSession}</dd>
      </div>
      <div className="flex justify-between gap-2">
        <dt className="text-muted">{t('plans.nextTarget')}</dt>
        <dd dir="ltr">
          {t('plans.pageNumber', { page: plan.data.nextTargetPage })}
        </dd>
      </div>
      <p className="text-xs text-muted">
        {plan.data.onTrack ? t('plans.onTrack') : t('plans.behind')}
      </p>
    </dl>
  );
}
