import { useMutation, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import QRCode from 'qrcode';
import { useParams } from 'react-router';
import type { MemberResponse } from '@ribat/shared';
import { apiFetch } from '../api/api-fetch';
import { BackLink, Card, ErrorText } from '../components/ui/form';
import { Button } from '../components/ui/button';

export function MemberIdCardPage() {
  const { id = '' } = useParams();
  const { t } = useTranslation();
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);

  const member = useQuery({
    queryKey: ['member', id],
    queryFn: () => apiFetch<MemberResponse>(`/api/v1/members/${id}`),
  });

  const issue = useMutation({
    mutationFn: () =>
      apiFetch<{ token: string }>(`/api/v1/members/${id}/access-token`, {
        method: 'POST',
      }),
    onSuccess: (data) => {
      setToken(data.token);
    },
  });

  const revoke = useMutation({
    mutationFn: () =>
      apiFetch(`/api/v1/members/${id}/access-token/revoke`, {
        method: 'POST',
      }),
    onSuccess: () => {
      setToken(null);
      setQrDataUrl(null);
    },
  });

  useEffect(() => {
    if (!token) {
      setQrDataUrl(null);
      return;
    }
    void QRCode.toDataURL(token, { width: 180, margin: 1 }).then(setQrDataUrl);
  }, [token]);

  if (member.isError) return <ErrorText error={member.error} />;
  if (!member.data) return <p className="text-sm text-muted">…</p>;

  return (
    <section className="grid gap-6 print:gap-2">
      <BackLink to={`/staff/members/${id}`}>{t('members.title')}</BackLink>
      <Card title={t('members.idCardTitle')}>
        <div
          id="ribat-id-card"
          className="mx-auto grid max-w-sm gap-4 rounded-2xl border-2 border-line bg-paper p-6 text-center print:border-ink"
        >
          <p className="text-lg font-semibold">{member.data.firstName}</p>
          <p className="text-sm text-muted">{member.data.familyName}</p>
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt=""
              className="mx-auto size-44 rounded-lg bg-white"
              width={180}
              height={180}
            />
          ) : (
            <p className="text-sm text-muted">{t('members.idCardIssueHint')}</p>
          )}
          <p className="text-xs text-muted">{t('members.idCardHint')}</p>
        </div>
        <div className="mt-4 flex flex-wrap gap-2 print:hidden">
          <Button
            type="button"
            onClick={() => issue.mutate()}
            disabled={issue.isPending}
          >
            {token ? t('members.idCardReissue') : t('members.idCardIssue')}
          </Button>
          {token ? (
            <>
              <Button
                type="button"
                variant="ghost"
                onClick={() => revoke.mutate()}
                disabled={revoke.isPending}
              >
                {t('members.idCardRevoke')}
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => window.print()}
              >
                {t('members.idCardPrint')}
              </Button>
            </>
          ) : null}
        </div>
      </Card>
    </section>
  );
}
