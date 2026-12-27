import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { AlertRuleResponse, UpdateAlertRuleInput } from '@ribat/shared';
import { apiFetch } from '../api/api-fetch';
import { PageHeader } from '../components/ui/form';
import { AlertDeliveriesLog } from './alerts/AlertDeliveriesLog';
import { AlertRulesList } from './alerts/AlertRulesList';

export function StaffAlertsPage() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const rules = useQuery({
    queryKey: ['alert-rules'],
    queryFn: () => apiFetch<AlertRuleResponse[]>('/api/v1/alert-rules'),
  });
  const deliveries = useQuery({
    queryKey: ['alert-deliveries'],
    queryFn: () =>
      apiFetch<{ summary: string; createdAt: string }[]>(
        '/api/v1/alert-deliveries',
      ),
  });

  const patch = useMutation({
    mutationFn: ({
      kind,
      body,
    }: {
      kind: string;
      body: UpdateAlertRuleInput;
    }) =>
      apiFetch<AlertRuleResponse>(`/api/v1/alert-rules/${kind}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['alert-rules'] }),
  });

  return (
    <section className="grid gap-6">
      <PageHeader title={t('alerts.title')} subtitle={t('alerts.subtitle')} />
      <div className="grid gap-4 lg:grid-cols-2">
        <AlertRulesList
          rules={rules.data}
          onToggle={(kind, body) => patch.mutate({ kind, body })}
        />
        <AlertDeliveriesLog deliveries={deliveries.data} />
      </div>
    </section>
  );
}
