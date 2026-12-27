import { z } from 'zod';
import { isoDate, requiredName, uuid } from './fields.js';

export const OrgHolidayScopeSchema = z.enum(['ORGANIZATION', 'COURSES']);
export type OrgHolidayScope = z.infer<typeof OrgHolidayScopeSchema>;

export const CreateOrgHolidaySchema = z.object({
  label: requiredName,
  from: isoDate,
  to: isoDate,
  scope: OrgHolidayScopeSchema.default('ORGANIZATION'),
  courseIds: z.array(uuid).default([]),
});
export type CreateOrgHolidayInput = z.infer<typeof CreateOrgHolidaySchema>;

export const OrgHolidayResponseSchema = z.object({
  id: uuid,
  label: z.string(),
  from: isoDate,
  to: isoDate,
  scope: OrgHolidayScopeSchema,
  courseIds: z.array(uuid),
});
export type OrgHolidayResponse = z.infer<typeof OrgHolidayResponseSchema>;
