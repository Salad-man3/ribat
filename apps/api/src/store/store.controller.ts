import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import {
  CreateStoreItemSchema,
  CreateStoreRedemptionSchema,
  UpdateStoreRedemptionStatusSchema,
  type CreateStoreItemInput,
  type CreateStoreRedemptionInput,
  type UpdateStoreRedemptionStatusInput,
} from '@ribat/shared';
import {
  CurrentOrg,
  OrgRoute,
  type OrgContext,
} from '../auth/org-context.guard';
import { createZodValidationPipe } from '../common/zod-validation.pipe';
import { StoreService } from './store.service';

const id = new ParseUUIDPipe();

@Controller()
export class StoreController {
  constructor(private readonly store: StoreService) {}

  @Get('store/items')
  @OrgRoute('members.manage')
  storeItems(@CurrentOrg() org: OrgContext) {
    return this.store.listStoreItems(org);
  }

  @Post('store/items')
  @OrgRoute('organization.manage')
  createItem(
    @CurrentOrg() org: OrgContext,
    @Body(createZodValidationPipe(CreateStoreItemSchema))
    body: CreateStoreItemInput,
  ) {
    return this.store.createStoreItem(org, body);
  }

  @Post('store/redemptions')
  @OrgRoute('members.manage')
  redeem(
    @CurrentOrg() org: OrgContext,
    @Body(createZodValidationPipe(CreateStoreRedemptionSchema))
    body: CreateStoreRedemptionInput,
  ) {
    return this.store.requestRedemption(org, body.memberId, body.itemId);
  }

  @Patch('store/redemptions/:id')
  @OrgRoute('organization.manage')
  redemptionStatus(
    @CurrentOrg() org: OrgContext,
    @Param('id', id) redemptionId: string,
    @Body(createZodValidationPipe(UpdateStoreRedemptionStatusSchema))
    body: UpdateStoreRedemptionStatusInput,
  ) {
    return this.store.updateRedemption(org, redemptionId, body.status);
  }
}
