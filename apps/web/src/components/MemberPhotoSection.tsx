import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { apiFetch } from '../api/api-fetch';
import { useOrganization } from '../hooks/use-me';
import { Button } from './ui/button';
import { Card, ErrorText } from './ui/form';

export function MemberPhotoSection({ memberId }: { memberId: string }) {
  const { t } = useTranslation();
  const org = useOrganization();
  const input = useRef<HTMLInputElement>(null);
  const qc = useQueryClient();
  const url = useQuery({
    queryKey: ['member-photo', memberId],
    queryFn: () =>
      apiFetch<{ url: string }>(`/api/v1/members/${memberId}/photo/url`),
    enabled: org.data?.photosEnabled === true,
    retry: false,
  });

  const upload = useMutation({
    mutationFn: async (file: File) => {
      const buf = await file.arrayBuffer();
      await apiFetch(`/api/v1/members/${memberId}/photo`, {
        method: 'POST',
        headers: { 'Content-Type': file.type || 'image/jpeg' },
        body: buf,
      });
    },
    onSuccess: () =>
      void qc.invalidateQueries({ queryKey: ['member-photo', memberId] }),
  });

  if (!org.data?.photosEnabled) return null;

  return (
    <Card title={t('members.photoTitle')}>
      {url.data?.url ? (
        <img
          src={url.data.url}
          alt=""
          className="mb-3 max-h-40 rounded-lg border border-line object-cover"
        />
      ) : (
        <p className="mb-3 text-sm text-muted">{t('members.photoEmpty')}</p>
      )}
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) upload.mutate(file);
        }}
      />
      <Button type="button" onClick={() => input.current?.click()}>
        {t('members.photoUpload')}
      </Button>
      {upload.isError ? <ErrorText error={upload.error} /> : null}
    </Card>
  );
}
