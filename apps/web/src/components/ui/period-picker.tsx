import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '../../lib/utils';
import { inputClass } from './form';

type PeriodPickerProps = {
  from: string;
  to: string;
  onFromChange: (v: string) => void;
  onToChange: (v: string) => void;
  label?: string;
  className?: string;
  actions?: ReactNode;
};

export function PeriodPicker({
  from,
  to,
  onFromChange,
  onToChange,
  label,
  className,
  actions,
}: PeriodPickerProps) {
  const { t } = useTranslation();
  return (
    <div
      className={cn('flex flex-wrap items-end gap-3', className)}
      aria-label={label}
      role="group"
    >
      <label className="grid gap-1 text-xs font-medium text-muted">
        <span>{t('period.from')}</span>
        <input
          type="date"
          className={inputClass}
          value={from}
          onChange={(e) => onFromChange(e.target.value)}
        />
      </label>
      <label className="grid gap-1 text-xs font-medium text-muted">
        <span>{t('period.to')}</span>
        <input
          type="date"
          className={inputClass}
          value={to}
          onChange={(e) => onToChange(e.target.value)}
        />
      </label>
      {actions}
    </div>
  );
}
