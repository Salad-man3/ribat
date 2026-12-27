import { NavButton } from '../../components/ui/nav-button';
import { Badge } from '../../components/ui/form';

export function TodayLane({
  title,
  empty,
  rows,
}: {
  title: string;
  empty: string;
  rows: {
    key: string;
    memberId: string;
    name: string;
    detail: string;
    badge?: string;
  }[];
}) {
  return (
    <div className="grid content-start gap-2">
      <p className="text-sm font-semibold">{title}</p>
      {rows.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line bg-paper/40 px-3 py-4 text-sm text-muted">
          {empty}
        </p>
      ) : (
        <ul className="grid gap-2">
          {rows.map((row) => (
            <li key={row.key}>
              <NavButton
                to={`/staff/members/${row.memberId}`}
                className="flex w-full items-center justify-between gap-2 rounded-xl border border-line bg-paper/40 px-3 py-2 text-start hover:border-accent/40"
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold">{row.name}</p>
                  <p className="truncate text-xs text-muted">{row.detail}</p>
                </div>
                {row.badge ? <Badge>{row.badge}</Badge> : null}
              </NavButton>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
