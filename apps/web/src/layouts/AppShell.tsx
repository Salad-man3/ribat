import { Outlet, useLocation, useNavigate } from 'react-router';
import { NavButton } from '../components/ui/nav-button';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { logout, switchView } from '../api/auth';
import { Emblem } from '../components/Emblem';
import { useActiveMembership, useOrganization } from '../hooks/use-me';
import { useBackgroundSync } from '../offline/outbox';
import { useNotifications } from '../pages/NotificationsPage';
import { cn } from '../lib/utils';
import {
  navFor,
  navZonesFor,
  phoneTabsFromNav,
  type NavEntry,
  type NavZone,
} from './app-nav';
import { NavGroup, NavZoneHeading } from './NavZoneHeading';
import { PhoneChrome } from './PhoneChrome';
import { ShellAccount } from './ShellAccount';
import { StaffTopBar } from './StaffTopBar';
import { ProgramFilterProvider } from '../hooks/use-program-filter';
import { navIconFor } from './nav-icons';

const navLinkClass = (isActive: boolean, quiet?: boolean) =>
  cn(
    'shrink-0 rounded-lg border-s-2 px-3 py-2 font-medium transition',
    quiet ? 'text-[13px]' : 'text-sm',
    isActive
      ? 'border-gold bg-white/15 text-chrome-ink'
      : 'border-transparent text-chrome-muted hover:bg-white/5 hover:text-chrome-ink',
  );

function NavEntries({
  entries,
  unread,
  membersExpanded,
  setMembersExpanded,
  pathname,
  quiet,
  onNavigate,
  collapsed,
}: {
  entries: NavEntry[];
  unread: number;
  membersExpanded: boolean;
  setMembersExpanded: (open: boolean) => void;
  pathname: string;
  quiet?: boolean;
  onNavigate?: () => void;
  collapsed?: boolean;
}) {
  const { t } = useTranslation();
  return entries.map((entry) => {
    if (entry.kind === 'link') {
      return (
        <NavButton
          key={entry.to}
          to={entry.to}
          end={entry.to === '/staff'}
          onClick={onNavigate}
          title={collapsed ? t(entry.label) : undefined}
          className={cn(
            'shrink-0 text-start',
            collapsed && 'justify-center px-2',
          )}
          activeClassName={navLinkClass(true, quiet)}
          inactiveClassName={navLinkClass(false, quiet)}
        >
          <span
            className={cn(
              'inline-flex items-center gap-2',
              collapsed && 'gap-0',
            )}
          >
            <span
              className="inline-flex w-5 shrink-0 justify-center text-base opacity-80"
              aria-hidden
            >
              {navIconFor(entry.label)}
            </span>
            <span className={cn(collapsed && 'sr-only')}>{t(entry.label)}</span>
          </span>
          {entry.to === '/notifications' && unread ? (
            <span
              className={cn(
                'rounded-full bg-chrome-ink px-1.5 text-xs font-semibold text-chrome',
                collapsed ? 'absolute end-1 top-1 size-2 p-0' : 'ms-2',
              )}
            >
              {!collapsed ? unread : null}
            </span>
          ) : null}
        </NavButton>
      );
    }

    const underMembers = pathname.startsWith(entry.matchPrefix);
    const open = membersExpanded || underMembers;
    const groupActive = underMembers;

    return (
      <NavGroup key={entry.matchPrefix} open={open && !collapsed}>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setMembersExpanded(!open)}
          title={collapsed ? t(entry.label) : undefined}
          className={cn(
            navLinkClass(groupActive, quiet),
            'relative flex w-full items-center justify-between text-start',
            collapsed && 'justify-center px-2',
          )}
        >
          <span
            className={cn(
              'inline-flex items-center gap-2',
              collapsed && 'gap-0',
            )}
          >
            <span
              className="inline-flex w-5 justify-center text-base opacity-80"
              aria-hidden
            >
              {navIconFor(entry.label)}
            </span>
            <span className={cn(collapsed && 'sr-only')}>{t(entry.label)}</span>
          </span>
          {!collapsed ? (
            <span className="text-xs opacity-70" aria-hidden>
              {open ? '▾' : '▸'}
            </span>
          ) : null}
        </button>
        {open && !collapsed ? (
          <div
            role="group"
            className="ms-3 grid gap-0.5 rounded-lg border border-white/25 bg-white/5 p-1"
          >
            {entry.children.map((child) => (
              <NavButton
                key={child.to}
                to={child.to}
                end={child.end}
                onClick={onNavigate}
                className="text-start text-[13px]"
                activeClassName={navLinkClass(true, true)}
                inactiveClassName={navLinkClass(false, true)}
              >
                {t(child.label)}
              </NavButton>
            ))}
          </div>
        ) : null}
      </NavGroup>
    );
  });
}

function SidebarNav({
  zones,
  utility,
  unread,
  membersExpanded,
  setMembersExpanded,
  pathname,
  collapsed,
}: {
  zones: NavZone[];
  utility: NavEntry[];
  unread: number;
  membersExpanded: boolean;
  setMembersExpanded: (open: boolean) => void;
  pathname: string;
  collapsed?: boolean;
}) {
  const { t } = useTranslation();
  const props = {
    unread,
    membersExpanded,
    setMembersExpanded,
    pathname,
  };
  return (
    <nav className="grid gap-1">
      {zones.map((zone, index) => {
        const showHeading =
          !collapsed && (zone.entries.length > 1 || zone.id !== 'today');
        const headingId = `nav-zone-${zone.id}`;
        return (
          <section
            key={zone.id}
            className={cn(index > 0 && 'mt-2')}
            aria-labelledby={showHeading ? headingId : undefined}
          >
            {showHeading ? (
              <NavZoneHeading id={headingId} label={t(zone.labelKey)} />
            ) : null}
            <div className="grid gap-1">
              <NavEntries
                entries={zone.entries}
                quiet={zone.id === 'record'}
                collapsed={collapsed}
                {...props}
              />
            </div>
          </section>
        );
      })}
      {utility.length ? (
        <div className="mt-3 grid gap-1 border-t border-white/15 pt-3">
          <NavEntries entries={utility} collapsed={collapsed} {...props} />
        </div>
      ) : null}
    </nav>
  );
}

export function AppShell() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { me, membership, activeView, can } = useActiveMembership();
  const org = useOrganization();
  const pointsEnabled = org.data?.pointsEnabled ?? false;
  useBackgroundSync();
  const unread = useNotifications(null).data?.unread ?? 0;
  const [membersExpanded, setMembersExpanded] = useState(
    location.pathname.startsWith('/staff/members'),
  );
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return localStorage.getItem('ribat-sidebar-collapsed') === '1';
    } catch {
      return false;
    }
  });
  const toggleSidebar = () => {
    setSidebarCollapsed((c) => {
      const next = !c;
      try {
        localStorage.setItem('ribat-sidebar-collapsed', next ? '1' : '0');
      } catch {
        /* ignore */
      }
      return next;
    });
  };
  useEffect(() => {
    if (location.pathname.startsWith('/staff/members'))
      setMembersExpanded(true);
  }, [location.pathname]);

  const roleNav: NavEntry[] = membership
    ? navFor(membership.role, activeView, can, pointsEnabled)
    : [{ kind: 'link', to: '/teach', label: 'nav.teach' }];

  const navZones = membership
    ? navZonesFor(membership.role, activeView, can, pointsEnabled)
    : [
        {
          id: 'today' as const,
          labelKey: 'nav.zone.today',
          entries: [
            { kind: 'link' as const, to: '/teach', label: 'nav.teach' },
          ],
        },
      ];

  const utilityNav: NavEntry[] = membership
    ? [
        { kind: 'link', to: '/notifications', label: 'nav.notifications' },
        { kind: 'link', to: '/account/devices', label: 'nav.devices' },
      ]
    : [];

  const nav: NavEntry[] = [...roleNav, ...utilityNav];

  const phoneTabs = phoneTabsFromNav(roleNav);

  const toggleView = useMutation({
    mutationFn: () => switchView(activeView === 'MEMBER' ? 'ADMIN' : 'MEMBER'),
    onSuccess: (data) => {
      queryClient.setQueryData(['me'], data);
      void queryClient.invalidateQueries();
      navigate('/', { replace: true });
    },
  });
  const signOut = useMutation({
    mutationFn: logout,
    onSettled: () => {
      queryClient.clear();
      navigate('/login', { replace: true });
    },
  });

  const accountProps = {
    phone: me.data?.identity.phone,
    role: membership?.role,
    activeView,
    onToggleView: () => toggleView.mutate(),
    togglePending: toggleView.isPending,
    onSignOut: () => signOut.mutate(),
    onLanguage: () =>
      void i18n.changeLanguage(i18n.language === 'ar' ? 'en' : 'ar'),
  };

  const navBlock = {
    zones: navZones,
    utility: utilityNav,
    unread,
    membersExpanded,
    setMembersExpanded,
    pathname: location.pathname,
  };

  return (
    <ProgramFilterProvider>
      <div
        className={cn(
          'min-h-dvh md:grid',
          sidebarCollapsed
            ? 'md:grid-cols-[4.5rem_1fr]'
            : 'md:grid-cols-[16.25rem_1fr]',
        )}
      >
        <aside className="chrome-lattice relative hidden border-e border-line bg-chrome text-chrome-ink shadow-sm md:sticky md:top-0 md:flex md:h-dvh md:flex-col">
          <div aria-hidden className="frieze-y absolute inset-y-0 end-0" />
          <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto overscroll-contain p-3 [scrollbar-gutter:stable]">
            <div
              className={cn(
                'flex items-center gap-3',
                sidebarCollapsed && 'justify-center',
              )}
            >
              <Emblem className="size-8 shrink-0" />
              <div className={cn(sidebarCollapsed && 'sr-only')}>
                <p className="font-brand text-2xl font-semibold">
                  {t('appName')}
                </p>
                <p className="mt-0.5 text-sm text-chrome-muted">
                  {membership?.organizationName}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={toggleSidebar}
              className="hidden min-h-9 rounded-lg border border-white/20 bg-white/5 text-xs font-semibold text-chrome-ink hover:bg-white/15 md:block"
              aria-expanded={!sidebarCollapsed}
            >
              {sidebarCollapsed ? '»' : '«'}
            </button>
            <SidebarNav {...navBlock} collapsed={sidebarCollapsed} />
            <div className={cn(sidebarCollapsed && 'sr-only')}>
              <ShellAccount {...accountProps} />
            </div>
          </div>
        </aside>

        <PhoneChrome
          nav={nav}
          navBlock={navBlock}
          tabs={phoneTabs}
          unread={unread}
          drawerOpen={drawerOpen}
          setDrawerOpen={setDrawerOpen}
          drawerAccount={<ShellAccount {...accountProps} />}
        />

        <div className="flex min-h-dvh min-w-0 flex-col bg-paper">
          {membership &&
          activeView !== 'MEMBER' &&
          membership.role !== 'GUARDIAN' ? (
            <StaffTopBar unread={unread} />
          ) : null}
          <main
            className={cn(
              'w-full flex-1 px-4 py-6 md:px-8 md:py-8',
              phoneTabs.length
                ? 'max-md:pb-[calc(4.25rem+env(safe-area-inset-bottom,0px))]'
                : 'max-md:pb-6',
            )}
          >
            <Outlet />
          </main>
        </div>
      </div>
    </ProgramFilterProvider>
  );
}
