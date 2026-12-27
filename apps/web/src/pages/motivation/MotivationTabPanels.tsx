import { useTranslation } from 'react-i18next';
import type { MemberPointsBalance, StoreItemResponse } from '@ribat/shared';
import { Button } from '../../components/ui/button';
import { Card, Field, inputClass } from '../../components/ui/form';

export function MotivationPointsPanel({
  pointsEnabled,
  onTogglePoints,
  memberId,
  onMemberIdChange,
  balance,
}: {
  pointsEnabled: boolean | undefined;
  onTogglePoints: () => void;
  memberId: string;
  onMemberIdChange: (id: string) => void;
  balance: MemberPointsBalance | undefined;
}) {
  const { t } = useTranslation();

  return (
    <Card title={t('motivation.points')}>
      <p className="text-sm text-muted">{t('motivation.pointsHint')}</p>
      <Button type="button" className="mt-3" onClick={onTogglePoints}>
        {pointsEnabled
          ? t('motivation.disablePoints')
          : t('motivation.enablePoints')}
      </Button>
      <Field label={t('motivation.lookupMember')} className="mt-4">
        <input
          className={inputClass}
          value={memberId}
          onChange={(e) => onMemberIdChange(e.target.value)}
          placeholder={t('motivation.memberIdPlaceholder')}
        />
      </Field>
      {balance ? (
        <p className="mt-2 text-sm">
          {t('motivation.balance', {
            earned: balance.earnedTotal,
            spend: balance.spendableBalance,
          })}
        </p>
      ) : null}
    </Card>
  );
}

export function MotivationStorePanel({
  items,
}: {
  items: StoreItemResponse[] | undefined;
}) {
  const { t } = useTranslation();

  return (
    <Card title={t('motivation.store')}>
      <ul className="grid gap-2 text-sm">
        {items?.map((item) => (
          <li
            key={item.id}
            className="flex justify-between rounded-lg border border-line px-3 py-2"
          >
            <span>{item.name}</span>
            <span>{item.costPoints}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export function MotivationLeaderboardPanel({
  rows,
}: {
  rows:
    | { rank: number; memberId: string; name: string; earnedTotal: number }[]
    | undefined;
}) {
  const { t } = useTranslation();

  return (
    <Card title={t('motivation.tabLeaderboard')}>
      <ol className="grid gap-2 text-sm">
        {rows?.map((row) => (
          <li
            key={row.memberId}
            className="flex justify-between rounded-lg border border-line px-3 py-2"
          >
            <span>
              #{row.rank} {row.name}
            </span>
            <span dir="ltr">{row.earnedTotal}</span>
          </li>
        ))}
      </ol>
    </Card>
  );
}

export function MotivationTvPanel({
  displays,
  onCreate,
}: {
  displays: { id: string; name: string; pairingCode: string }[] | undefined;
  onCreate: () => void;
}) {
  const { t } = useTranslation();

  return (
    <Card title={t('motivation.tv')}>
      <Button type="button" onClick={onCreate}>
        {t('motivation.createTv')}
      </Button>
      <ul className="mt-3 grid gap-2 text-sm">
        {displays?.map((row) => (
          <li key={row.id} className="rounded-lg border border-line px-3 py-2">
            {row.name} — {row.pairingCode}
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-muted">{t('motivation.tvHint')}</p>
    </Card>
  );
}
