import type { ReactNode } from 'react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '../../lib/utils';
import { inputClass } from './form';

export type DataTableColumn<T> = {
  key: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  className?: string;
  sortValue?: (row: T) => string | number | null;
};

type Density = 'comfortable' | 'compact';

type DataTableProps<T> = {
  rows: T[];
  columns: DataTableColumn<T>[];
  rowKey: (row: T) => string;
  search?: string;
  onSearchChange?: (q: string) => void;
  searchPlaceholder?: string;
  empty?: ReactNode;
  toolbar?: ReactNode;
  className?: string;
  density?: Density;
  selectable?: boolean;
  selectedKeys?: Set<string>;
  onSelectedKeysChange?: (keys: Set<string>) => void;
  bulkActions?: ReactNode;
  mobileCard?: (row: T) => ReactNode;
};

export function DataTable<T>({
  rows,
  columns,
  rowKey,
  search,
  onSearchChange,
  searchPlaceholder,
  empty,
  toolbar,
  className,
  density = 'comfortable',
  selectable,
  selectedKeys,
  onSelectedKeysChange,
  bulkActions,
  mobileCard,
}: DataTableProps<T>) {
  const { t } = useTranslation();
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const sorted = useMemo(() => {
    if (!sortKey) return rows;
    const col = columns.find((c) => c.key === sortKey);
    if (!col?.sortValue) return rows;
    const dir = sortDir === 'asc' ? 1 : -1;
    return [...rows].sort((a, b) => {
      const av = col.sortValue!(a);
      const bv = col.sortValue!(b);
      if (av === null && bv === null) return 0;
      if (av === null) return 1;
      if (bv === null) return -1;
      if (typeof av === 'number' && typeof bv === 'number') {
        return (av - bv) * dir;
      }
      return (
        String(av).localeCompare(String(bv), undefined, {
          numeric: true,
        }) * dir
      );
    });
  }, [rows, columns, sortKey, sortDir]);

  const rowPad = density === 'compact' ? 'py-1.5' : 'py-2.5';
  const allKeys = sorted.map((r) => rowKey(r));
  const allSelected =
    selectable &&
    selectedKeys &&
    allKeys.length > 0 &&
    allKeys.every((k) => selectedKeys.has(k));

  const toggleAll = () => {
    if (!onSelectedKeysChange) return;
    if (allSelected) onSelectedKeysChange(new Set());
    else onSelectedKeysChange(new Set(allKeys));
  };

  const toggleRow = (key: string) => {
    if (!onSelectedKeysChange || !selectedKeys) return;
    const next = new Set(selectedKeys);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    onSelectedKeysChange(next);
  };

  const onHeaderClick = (col: DataTableColumn<T>) => {
    if (!col.sortValue) return;
    if (sortKey !== col.key) {
      setSortKey(col.key);
      setSortDir('asc');
    } else {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    }
  };

  return (
    <div className={cn('grid gap-3', className)}>
      <div className="flex flex-wrap items-center gap-2">
        {onSearchChange ? (
          <input
            type="search"
            className={cn(inputClass, 'min-w-[12rem] flex-1')}
            value={search ?? ''}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={searchPlaceholder}
          />
        ) : null}
        {toolbar}
        {selectable && selectedKeys && selectedKeys.size > 0 ? (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-paper px-2 py-1 text-sm">
            <span className="text-muted">
              {t('table.selected', { count: selectedKeys.size })}
            </span>
            {bulkActions}
          </div>
        ) : null}
      </div>

      {mobileCard ? (
        <ul className="grid gap-2 md:hidden">
          {sorted.length === 0 ? (
            <li className="rounded-xl border border-line px-3 py-8 text-center text-muted">
              {empty ?? '—'}
            </li>
          ) : (
            sorted.map((row) => (
              <li
                key={rowKey(row)}
                className="rounded-xl border border-line bg-surface p-3"
              >
                {mobileCard(row)}
              </li>
            ))
          )}
        </ul>
      ) : null}

      <div
        className={cn(
          'overflow-x-auto rounded-xl border border-line',
          mobileCard && 'max-md:hidden',
        )}
      >
        <table className="w-full min-w-[32rem] text-left text-sm">
          <thead className="sticky top-0 z-[1] border-b border-line bg-paper text-xs uppercase text-muted">
            <tr>
              {selectable ? (
                <th className="w-10 px-2 py-2">
                  <input
                    type="checkbox"
                    checked={!!allSelected}
                    onChange={toggleAll}
                    aria-label={t('table.selectAll')}
                  />
                </th>
              ) : null}
              {columns.map((c) => (
                <th
                  key={c.key}
                  className={cn(
                    'px-3 py-2 font-semibold',
                    c.sortValue && 'cursor-pointer select-none hover:text-ink',
                    c.className,
                  )}
                  onClick={() => onHeaderClick(c)}
                >
                  <span className="inline-flex items-center gap-1">
                    {c.header}
                    {sortKey === c.key ? (
                      <span aria-hidden>{sortDir === 'asc' ? '↑' : '↓'}</span>
                    ) : null}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sorted.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length + (selectable ? 1 : 0)}
                  className="px-3 py-8 text-center text-muted"
                >
                  {empty ?? '—'}
                </td>
              </tr>
            ) : (
              sorted.map((row) => {
                const key = rowKey(row);
                return (
                  <tr
                    key={key}
                    className="border-b border-line/70 last:border-0 hover:bg-paper/60"
                  >
                    {selectable ? (
                      <td className="px-2">
                        <input
                          type="checkbox"
                          checked={selectedKeys?.has(key) ?? false}
                          onChange={() => toggleRow(key)}
                          aria-label={t('table.selectRow')}
                        />
                      </td>
                    ) : null}
                    {columns.map((c) => (
                      <td
                        key={c.key}
                        className={cn('px-3', rowPad, c.className)}
                      >
                        {c.cell(row)}
                      </td>
                    ))}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
