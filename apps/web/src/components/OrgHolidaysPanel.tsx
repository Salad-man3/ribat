import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { CreateOrgHolidayInput, OrgHolidayResponse } from '@ribat/shared';
import { apiFetch } from '../api/api-fetch';
import { Button } from './ui/button';
import { Card, Field, inputClass } from './ui/form';
import { today } from '../lib/domain';

export function OrgHolidaysPanel() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const holidays = useQuery({
    queryKey: ['org-holidays'],
    queryFn: () =>
      apiFetch<OrgHolidayResponse[]>('/api/v1/org-holidays'),
  });
  const [form, setForm] = useState<CreateOrgHolidayInput>({
    label: '',
    from: today(),
    to: today(),
    scope: 'ORGANIZATION',
    courseIds: [],
  });

  const create = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/org-holidays', {
        method: 'POST',
        body: JSON.stringify(form),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['org-holidays'] });
      setForm({ ...form, label: '' });
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/v1/org-holidays/${id}`, { method: 'DELETE' }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['org-holidays'] }),
  });

  return (
    <Card title={t('organization.holidaysTitle')}>
      <ul className="mb-4 grid gap-2 text-sm">
        {holidays.data?.map((h) => (
          <li
            key={h.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line px-3 py-2"
          >
            <span>
              {h.label}{' '}
              <span className="text-muted" dir="ltr">
                {h.from} → {h.to}
              </span>
            </span>
            <Button
              type="button"
              variant="ghost"
              onClick={() => remove.mutate(h.id)}
            >
              {t('common.delete')}
            </Button>
          </li>
        ))}
      </ul>
      <form
        className="grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          create.mutate();
        }}
      >
        <Field label={t('organization.holidayLabel')}>
          <input
            className={inputClass}
            value={form.label}
            onChange={(e) => setForm({ ...form, label: e.target.value })}
            required
          />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t('organization.holidayFrom')}>
            <input
              type="date"
              className={inputClass}
              value={form.from}
              onChange={(e) => setForm({ ...form, from: e.target.value })}
            />
          </Field>
          <Field label={t('organization.holidayTo')}>
            <input
              type="date"
              className={inputClass}
              value={form.to}
              onChange={(e) => setForm({ ...form, to: e.target.value })}
            />
          </Field>
        </div>
        <Button type="submit" disabled={create.isPending}>
          {t('organization.holidayAdd')}
        </Button>
      </form>
    </Card>
  );
}