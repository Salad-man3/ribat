import { z } from 'zod';
import { isoDate, uuid } from './fields.js';

export const MemorizationPlanStatusSchema = z.enum([
  'ACTIVE',
  'PAUSED',
  'COMPLETED',
]);

export const CreateMemorizationPlanSchema = z
  .object({
    courseId: uuid.optional(),
    memberId: uuid.optional(),
    materialId: uuid,
    pagesPerSession: z.number().int().min(1).max(60),
    startDate: isoDate,
  })
  .refine((v) => Boolean(v.courseId) !== Boolean(v.memberId), {
    message: 'Set exactly one of courseId or memberId',
  });
export type CreateMemorizationPlanInput = z.infer<
  typeof CreateMemorizationPlanSchema
>;

export const MemorizationPlanResponseSchema = z.object({
  id: uuid,
  courseId: uuid.nullable(),
  memberId: uuid.nullable(),
  materialId: uuid,
  pagesPerSession: z.number().int(),
  startDate: isoDate,
  status: MemorizationPlanStatusSchema,
});
export type MemorizationPlanResponse = z.infer<
  typeof MemorizationPlanResponseSchema
>;
