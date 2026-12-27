import { z } from 'zod';
import { isoDate, uuid } from './fields.js';

export const StaffDecisionItemSchema = z.object({
  kind: z.enum(['JOIN', 'EXCUSE', 'STORE']),
  id: uuid,
  title: z.string(),
  createdAt: z.string(),
});
export type StaffDecisionItem = z.infer<typeof StaffDecisionItemSchema>;

export const StaffSearchResultSchema = z.object({
  members: z.array(
    z.object({ id: uuid, name: z.string(), href: z.string() }),
  ),
  courses: z.array(
    z.object({ id: uuid, name: z.string(), href: z.string() }),
  ),
});
export type StaffSearchResult = z.infer<typeof StaffSearchResultSchema>;

const StaffHomeSetupItemSchema = z.object({
  id: z.string(),
  href: z.string(),
  done: z.boolean(),
});

const StaffHomeTrendPointSchema = z.object({
  date: isoDate,
  rate: z.number().nullable(),
});

const StaffHomeHalaqaSchema = z.object({
  sessionId: uuid,
  courseId: uuid,
  courseName: z.string(),
  startsAt: z.string(),
  endsAt: z.string(),
  rosterCount: z.number().int(),
  attendanceCount: z.number().int(),
  recordingComplete: z.boolean(),
});

export const StaffHomeDashboardSchema = z.object({
  activeMembers: z.number().int(),
  activeCourses: z.number().int(),
  attendanceRate: z.number().nullable(),
  pagesMemorized: z.number().int(),
  decisionsCount: z.number().int(),
  priorAttendanceRate: z.number().nullable(),
  priorPagesMemorized: z.number().int().nullable(),
  setupChecklist: z.array(StaffHomeSetupItemSchema),
  attendanceTrend: z.array(StaffHomeTrendPointSchema),
  fallingBehind: z.array(
    z.object({
      memberId: uuid,
      memberName: z.string(),
      attendanceRate: z.number(),
      countableMarks: z.number().int().positive(),
    }),
  ),
  topMembers: z.array(
    z.object({
      memberId: uuid,
      memberName: z.string(),
      pagesMemorized: z.number().int(),
    }),
  ),
  todayHalaqat: z.array(StaffHomeHalaqaSchema),
});
export type StaffHomeDashboard = z.infer<typeof StaffHomeDashboardSchema>;