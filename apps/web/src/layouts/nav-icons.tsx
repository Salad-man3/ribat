const ICONS: Record<string, string> = {
  'nav.staff': '⌂',
  'nav.decisions': '✓',
  'nav.calendar': '📅',
  'nav.members': '👥',
  'nav.membersDirectory': '◎',
  'nav.accountMgmt': '🔑',
  'nav.team': '🧑‍🏫',
  'nav.roles': '⚿',
  'placement.title': '⊞',
  'nav.courses': '📖',
  'nav.doroos': '📄',
  'nav.plans': '🎯',
  'nav.materials': '📚',
  'nav.reports': '📊',
  'nav.tab.reports': '📈',
  'nav.alerts': '⚠',
  'nav.excuses': '✎',
  'nav.motivation': '★',
  'nav.organization': '⚙',
  'nav.audit': '⎋',
  'nav.announcements': '📢',
  'nav.library': '🗂',
  'nav.notifications': '🔔',
  'nav.devices': '📱',
  'nav.teach': '▶',
  'nav.member': '◇',
  'nav.profile': '◆',
};

export function navIconFor(labelKey: string): string {
  return ICONS[labelKey] ?? '•';
}
