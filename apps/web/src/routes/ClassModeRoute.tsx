import { Navigate, Outlet } from 'react-router';
import { useTranslation } from 'react-i18next';
import { ApiError } from '../api/api-fetch';
import { Empty } from '../components/ui/form';
import { useActiveMembership, useMe } from '../hooks/use-me';
import { db } from '../offline/db';
import { useLive } from '../offline/outbox';

/** Class mode stays reachable offline, but a signed-out phone must not keep the last teacher's roster. */
export function ClassModeRoute() {
  const { t } = useTranslation();
  const me = useMe();
  const { membership } = useActiveMembership();
  const row = useLive(async () => (await db.kit.get('current')) ?? null);

  if (me.isLoading) {
    return (
      <div className="grid min-h-dvh place-items-center text-sm text-muted">
        …
      </div>
    );
  }

  const offline = me.isError && !(me.error instanceof ApiError);
  if (!me.data && !offline) {
    return <Navigate to="/login" replace />;
  }
  if (
    me.data &&
    row?.kit &&
    membership?.memberId &&
    row.kit.memberId !== membership.memberId
  ) {
    return <Empty>{t('classMode.wrongAccount')}</Empty>;
  }
  return <Outlet />;
}
