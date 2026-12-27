import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { apiFetch } from '../api/api-fetch';

/** Public-style read-only leaderboard shell (paired code validated server-side later). */
export function TvDisplayPage() {
  const { code = '' } = useParams();
  const { t } = useTranslation();
  const board = useQuery({
    queryKey: ['tv-public', code],
    queryFn: () =>
      apiFetch<{ title: string; rows: { name: string; score: number }[] }>(
        `/api/v1/public/tv/${encodeURIComponent(code)}`,
      ),
    retry: false,
  });

  if (board.isError) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-ink text-surface">
        <p>{t('motivation.tvInvalid')}</p>
      </main>
    );
  }

  return (
    <main className="min-h-dvh bg-ink px-6 py-10 text-surface">
      <h1 className="font-display text-3xl">
        {board.data?.title ?? t('motivation.tvLoading')}
      </h1>
      <ol className="mt-8 grid gap-3 text-xl">
        {board.data?.rows.map((row, i) => (
          <li
            key={i}
            className="flex justify-between border-b border-white/20 pb-2"
          >
            <span>{row.name}</span>
            <span className="tabular-nums">{row.score}</span>
          </li>
        ))}
      </ol>
    </main>
  );
}
