import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { MemberPointsBalance, StoreItemResponse } from '@ribat/shared';
import { apiFetch } from '../api/api-fetch';
import { useOrganization } from '../hooks/use-me';
import { PageHeader } from '../components/ui/form';
import { RecordTabs } from '../components/ui/record-tabs';
import {
  MotivationLeaderboardPanel,
  MotivationPointsPanel,
  MotivationStorePanel,
  MotivationTvPanel,
} from './motivation/MotivationTabPanels';

export function StaffMotivationPage() {
  const { t } = useTranslation();
  const org = useOrganization();
  const [tab, setTab] = useState<'points' | 'store' | 'leaderboard' | 'tv'>(
    'points',
  );
  const qc = useQueryClient();

  const items = useQuery({
    queryKey: ['store-items'],
    queryFn: () => apiFetch<StoreItemResponse[]>('/api/v1/store/items'),
    enabled: tab === 'store',
  });

  const board = useQuery({
    queryKey: ['leaderboard'],
    queryFn: () =>
      apiFetch<
        { rank: number; memberId: string; name: string; earnedTotal: number }[]
      >('/api/v1/leaderboard'),
    enabled: tab === 'leaderboard',
  });

  const tv = useQuery({
    queryKey: ['tv-displays'],
    queryFn: () =>
      apiFetch<{ id: string; name: string; pairingCode: string }[]>(
        '/api/v1/tv-displays',
      ),
    enabled: tab === 'tv',
  });

  const togglePoints = useMutation({
    mutationFn: (pointsEnabled: boolean) =>
      apiFetch('/api/v1/organization', {
        method: 'PATCH',
        body: JSON.stringify({ pointsEnabled }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['organization'] });
    },
  });

  const createTv = useMutation({
    mutationFn: (name: string) =>
      apiFetch('/api/v1/tv-displays', {
        method: 'POST',
        body: JSON.stringify({ name }),
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['tv-displays'] }),
  });

  const [memberId, setMemberId] = useState('');
  const balance = useQuery({
    queryKey: ['member-points', memberId],
    queryFn: () =>
      apiFetch<MemberPointsBalance>(`/api/v1/members/${memberId}/points`),
    enabled: memberId.length > 10,
  });

  return (
    <section className="grid gap-6">
      <PageHeader
        title={t('motivation.title')}
        subtitle={t('motivation.subtitle')}
      />
      <RecordTabs
        tabs={[
          { id: 'points', label: t('motivation.tabPoints') },
          { id: 'store', label: t('motivation.tabStore') },
          { id: 'leaderboard', label: t('motivation.tabLeaderboard') },
          { id: 'tv', label: t('motivation.tabTv') },
        ]}
        active={tab}
        onChange={setTab}
      />
      {tab === 'points' ? (
        <MotivationPointsPanel
          pointsEnabled={org.data?.pointsEnabled}
          onTogglePoints={() =>
            togglePoints.mutate(!org.data?.pointsEnabled)
          }
          memberId={memberId}
          onMemberIdChange={setMemberId}
          balance={balance.data}
        />
      ) : null}
      {tab === 'store' ? <MotivationStorePanel items={items.data} /> : null}
      {tab === 'leaderboard' ? (
        <MotivationLeaderboardPanel rows={board.data} />
      ) : null}
      {tab === 'tv' ? (
        <MotivationTvPanel
          displays={tv.data}
          onCreate={() => createTv.mutate(t('motivation.defaultTvName'))}
        />
      ) : null}
    </section>
  );
}