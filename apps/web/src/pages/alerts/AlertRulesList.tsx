import { useTranslation } from 'react-i18next';
import type { AlertRuleResponse, UpdateAlertRuleInput } from '@ribat/shared';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/form';

export function AlertRulesList({
  rules,
  onToggle,
}: {
  rules: AlertRuleResponse[] | undefined;
  onToggle: (kind: string, body: UpdateAlertRuleInput) => void;
}) {
  const { t } = useTranslation();

  return (
    <Card title={t('alerts.rules')}>
      <ul className="grid gap-3">
        {rules?.map((rule) => (
          <li
            key={rule.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line p-3"
          >
            <div>
              <p className="font-medium">{t(`alerts.kind.${rule.kind}`)}</p>
              <p className="text-xs text-muted">
                {t('alerts.threshold', { count: rule.threshold })}
              </p>
            </div>
            <Button
              type="button"
              variant={rule.enabled ? 'primary' : 'ghost'}
              onClick={() =>
                onToggle(rule.kind, { enabled: !rule.enabled })
              }
            >
              {rule.enabled ? t('alerts.on') : t('alerts.off')}
            </Button>
          </li>
        ))}
      </ul>
    </Card>
  );
}