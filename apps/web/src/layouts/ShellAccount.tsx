import { useTranslation } from 'react-i18next';
import type { MembershipRole } from '@ribat/shared';
import { Button } from '../components/ui/button';
import { ThemePicker } from '../components/ThemePicker';
import { CalendarPicker } from '../components/CalendarPicker';
import { cn } from '../lib/utils';

const rowClass =
  'flex min-h-11 w-full items-center rounded-lg px-3 text-start text-sm font-medium text-chrome-ink hover:bg-white/10';

type Props = {
  phone?: string;
  role?: MembershipRole;
  activeView: 'ADMIN' | 'MEMBER' | null;
  onToggleView: () => void;
  togglePending: boolean;
  onSignOut: () => void;
  onLanguage: () => void;
};

export function ShellAccount({
  phone,
  role,
  activeView,
  onToggleView,
  togglePending,
  onSignOut,
  onLanguage,
}: Props) {
  const { t, i18n } = useTranslation();

  return (
    <details
      className="group mt-auto border-t border-white/20 pt-3"
      onToggle={(event) => {
        if (event.currentTarget.open) {
          event.currentTarget.scrollIntoView({
            block: 'end',
            inline: 'nearest',
          });
        }
      }}
    >
      <summary
        className={cn(
          rowClass,
          'cursor-pointer list-none [&::-webkit-details-marker]:hidden',
        )}
      >
        <span className="min-w-0 flex-1 truncate">
          {phone ?? t('shell.accountMenu')}
          {role ? (
            <span className="mt-0.5 block truncate text-xs font-normal text-chrome-muted">
              {t(`roles.${role}`)}
            </span>
          ) : null}
        </span>
        <span
          className="text-xs text-chrome-muted transition-transform group-open:rotate-180"
          aria-hidden
        >
          ▾
        </span>
      </summary>
      <div
        role="group"
        className="ms-3 mt-1 hidden grid-cols-1 gap-0.5 rounded-lg border border-white/25 bg-white/5 p-1 group-open:grid"
      >
        {activeView ? (
          <Button
            type="button"
            variant="chrome"
            className={cn(rowClass, 'justify-start')}
            onClick={onToggleView}
            disabled={togglePending}
          >
            {activeView === 'ADMIN'
              ? t('shell.switchToMember')
              : t('shell.switchToAdmin')}
          </Button>
        ) : null}
        <Button
          type="button"
          variant="chrome"
          className={cn(rowClass, 'justify-start')}
          onClick={onLanguage}
        >
          {i18n.language === 'ar' ? t('switchToEnglish') : t('switchToArabic')}
        </Button>
        <CalendarPicker variant="chrome" className={cn(rowClass, 'border-0')} />
        <ThemePicker
          variant="chrome"
          className={cn(rowClass, 'justify-start border-0')}
        />
        <Button
          type="button"
          variant="chrome"
          className={cn(
            rowClass,
            'justify-start text-chrome-muted hover:text-chrome-ink',
          )}
          onClick={onSignOut}
        >
          {t('shell.signOut')}
        </Button>
      </div>
    </details>
  );
}
