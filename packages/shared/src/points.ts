import { z } from 'zod';
import { requiredName, uuid } from './fields.js';

export const PointActivityResponseSchema = z.object({
  id: uuid,
  key: z.string(),
  label: z.string(),
  points: z.number().int(),
  active: z.boolean(),
});
export type PointActivityResponse = z.infer<typeof PointActivityResponseSchema>;

export const CreatePointEntrySchema = z.object({
  memberId: uuid,
  earnedDelta: z.number().int().optional(),
  spendDelta: z.number().int().optional(),
  note: z.string().trim().max(500).optional(),
});
export type CreatePointEntryInput = z.infer<typeof CreatePointEntrySchema>;

export const MemberPointsBalanceSchema = z.object({
  memberId: uuid,
  earnedTotal: z.number().int(),
  spendableBalance: z.number().int(),
});
export type MemberPointsBalance = z.infer<typeof MemberPointsBalanceSchema>;

export const CreateTvDisplaySchema = z.object({
  name: requiredName,
});
export type CreateTvDisplayInput = z.infer<typeof CreateTvDisplaySchema>;
