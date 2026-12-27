import { useTranslation } from 'react-i18next';
import { Card } from '../../components/ui/form';

export function AlertDeliveriesLog({
  deliveries,
}: {
  deliveries: { summary: string; createdAt: string }[] | undefined;
}) {
  const { t } = useTranslation();

  return (
    <Card title={t('alerts.sentLog')}>
      <ul className="grid max-h-96 gap-2 overflow-y-auto text-sm">
        {(deliveries ?? []).map((row, i) => (
          <li key={i} className="border-b border-line pb-2">
            <p>{row.summary}</p>
            <p className="text-xs text-muted">{row.createdAt}</p>
          </li>
        ))}
      </ul>
    </Card>
  );
}
