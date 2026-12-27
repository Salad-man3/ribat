import { z } from 'zod';
import { uuid } from './fields.js';

export const AlertRuleKindSchema = z.enum([
  'CONSECUTIVE_ABSENCE',
  'CONSECUTIVE_LATE',
  'NO_RECITATION',
  'PAGES_MILESTONE',
]);
export type AlertRuleKind = z.infer<typeof AlertRuleKindSchema>;

export const UpdateAlertRuleSchema = z.object({
  enabled: z.boolean().optional(),
  threshold: z.number().int().min(1).max(365).optional(),
  notifyGuardian: z.boolean().optional(),
  notifyTeacher: z.boolean().optional(),
  notifyStaff: z.boolean().optional(),
  repeatEveryDays: z.number().int().min(1).max(90).nullable().optional(),
});
export type UpdateAlertRuleInput = z.infer<typeof UpdateAlertRuleSchema>;

export const AlertRuleResponseSchema = z.object({
  id: uuid,
  kind: AlertRuleKindSchema,
  enabled: z.boolean(),
  threshold: z.number().int(),
  notifyGuardian: z.boolean(),
  notifyTeacher: z.boolean(),
  notifyStaff: z.boolean(),
  repeatEveryDays: z.number().int().nullable(),
});
export type AlertRuleResponse = z.infer<typeof AlertRuleResponseSchema>;
