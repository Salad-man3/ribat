import { useTranslation } from 'react-i18next';
import { NavButton } from '../components/ui/nav-button';
import { Card, PageHeader } from '../components/ui/form';

/** Staff roster hub — links to roles and member directory teachers filter (later). */
export function StaffTeamPage() {
  const { t } = useTranslation();
  return (
    <section className="grid gap-6">
      <PageHeader title={t('team.title')} subtitle={t('team.subtitle')} />
      <Card>
        <NavButton
          to="/staff/roles"
          className="block rounded-xl border border-line px-4 py-3 font-medium hover:border-accent"
        >
          {t('nav.roles')}
        </NavButton>
      </Card>
    </section>
  );
}
