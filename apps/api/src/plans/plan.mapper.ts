import { toDateString } from '../common/zoned-time';

export function toMemorizationPlanResponse(row: {
  id: string;
  courseId: string | null;
  memberId: string | null;
  materialId: string;
  pagesPerSession: number;
  startDate: Date;
  status: 'ACTIVE' | 'PAUSED' | 'COMPLETED';
}) {
  return {
    id: row.id,
    courseId: row.courseId,
    memberId: row.memberId,
    materialId: row.materialId,
    pagesPerSession: row.pagesPerSession,
    startDate: toDateString(row.startDate),
    status: row.status,
  };
}
