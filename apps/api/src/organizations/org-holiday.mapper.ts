import { toDateString } from '../common/zoned-time';

export function toOrgHolidayResponse(row: {
  id: string;
  label: string;
  fromDate: Date;
  toDate: Date;
  scope: 'ORGANIZATION' | 'COURSES';
  courseIds: unknown;
}) {
  return {
    id: row.id,
    label: row.label,
    from: toDateString(row.fromDate),
    to: toDateString(row.toDate),
    scope: row.scope,
    courseIds: Array.isArray(row.courseIds) ? (row.courseIds as string[]) : [],
  };
}
