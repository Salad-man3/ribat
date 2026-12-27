import { z } from 'zod';
import { requiredName, uuid } from './fields.js';

export const CreateStoreItemSchema = z.object({
  name: requiredName,
  costPoints: z.number().int().min(1),
  stock: z.number().int().min(0).nullable().optional(),
});
export type CreateStoreItemInput = z.infer<typeof CreateStoreItemSchema>;

export const StoreItemResponseSchema = z.object({
  id: uuid,
  name: z.string(),
  costPoints: z.number().int(),
  stock: z.number().int().nullable(),
  active: z.boolean(),
});
export type StoreItemResponse = z.infer<typeof StoreItemResponseSchema>;

export const StoreRedemptionStatusSchema = z.enum([
  'APPROVED',
  'DELIVERED',
  'REJECTED',
  'REFUNDED',
]);

export const CreateStoreRedemptionSchema = z.object({
  memberId: uuid,
  itemId: uuid,
});
export type CreateStoreRedemptionInput = z.infer<
  typeof CreateStoreRedemptionSchema
>;

export const UpdateStoreRedemptionStatusSchema = z.object({
  status: StoreRedemptionStatusSchema,
});
export type UpdateStoreRedemptionStatusInput = z.infer<
  typeof UpdateStoreRedemptionStatusSchema
>;
