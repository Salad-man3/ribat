import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type {
  CreateMemorizationPlanInput,
  MaterialResponse,
  MemorizationPlanResponse,
} from '@ribat/shared';
import { apiFetch } from '../api/api-fetch';
import { MemberCombobox } from '../components/MemberCombobox';
import { Button } from '../components/ui/button';
import {
  Card,
  Empty,
  ErrorText,
  Field,
  PageHeader,
  inputClass,
} from '../components/ui/form';

export function StaffPlansPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [memberId, setMemberId] = useState('');
  const [materialId, setMaterialId] = useState('');
  const [pagesPerSession, setPagesPerSession] = useState(2);
  const [startDate, setStartDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const plans = useQuery({
    queryKey: ['memorization-plans'],
    queryFn: () =>
      apiFetch<MemorizationPlanResponse[]>('/api/v1/memorization-plans'),
  });
  const materials = useQuery({
    queryKey: ['materials'],
    queryFn: () => apiFetch<MaterialResponse[]>('/api/v1/materials'),
  });
  const create = useMutation({
    mutationFn: (body: CreateMemorizationPlanInput) =>
      apiFetch<MemorizationPlanResponse>('/api/v1/memorization-plans', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['memorization-plans'] });
      setMemberId('');
    },
  });

  const memMaterials =
    materials.data?.filter((m) => m.kind === 'QURAN') ?? [];

  return (
    <section className="grid gap-6">
      <PageHeader title={t('plans.title')} subtitle={t('plans.subtitle')} />
      <Card title={t('plans.createTitle')}>
        <form
          className="grid gap-3 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!memberId || !materialId) return;
            create.mutate({
              memberId,
              materialId,
              pagesPerSession,
              startDate,
            });
          }}
        >
          <Field label={t('members.title')}>
            <MemberCombobox value={memberId} onChange={setMemberId} />
          </Field>
          <Field label={t('materials.title')}>
            <select
              className={inputClass}
              value={materialId}
              onChange={(e) => setMaterialId(e.target.value)}
              required
            >
              <option value="">{t('plans.pickMaterial')}</option>
              {memMaterials.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t('plans.pagesPerSession')}>
            <input
              type="number"
              min={1}
              max={60}
              className={inputClass}
              value={pagesPerSession}
              onChange={(e) => setPagesPerSession(Number(e.target.value))}
            />
          </Field>
          <Field label={t('plans.startDate')}>
            <input
              type="date"
              className={inputClass}
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </Field>
          <Button
            type="submit"
            className="sm:col-span-2 sm:w-fit"
            disabled={create.isPending}
          >
            {t('plans.create')}
          </Button>
          {create.isError ? <ErrorText error={create.error} /> : null}
        </form>
      </Card>
      <Card title={t('plans.activeList')}>
        {plans.data?.length ? (
          <ul className="grid gap-2 text-sm">
            {plans.data.map((p) => (
              <li
                key={p.id}
                className="rounded-xl border border-line px-3 py-2"
              >
                {t('plans.row', {
                  pages: p.pagesPerSession,
                  start: p.startDate,
                })}{' '}
                <span className="text-muted">({p.status})</span>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>{t('plans.empty')}</Empty>
        )}
      </Card>
    </section>
  );
}