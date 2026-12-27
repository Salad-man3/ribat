import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import {
  CreateMemorizationPlanSchema,
  type CreateMemorizationPlanInput,
} from '@ribat/shared';
import {
  CurrentOrg,
  OrgRoute,
  type OrgContext,
} from '../auth/org-context.guard';
import { createZodValidationPipe } from '../common/zod-validation.pipe';
import { PlansService } from './plans.service';

const id = new ParseUUIDPipe();

@Controller()
export class PlansController {
  constructor(private readonly plans: PlansService) {}

  @Get('memorization-plans')
  @OrgRoute('courses.manage')
  listPlans(@CurrentOrg() org: OrgContext) {
    return this.plans.listPlans(org);
  }

  @Post('memorization-plans')
  @OrgRoute('courses.manage')
  createPlan(
    @CurrentOrg() org: OrgContext,
    @Body(createZodValidationPipe(CreateMemorizationPlanSchema))
    body: CreateMemorizationPlanInput,
  ) {
    return this.plans.createPlan(org, body);
  }

  @Get('members/:memberId/memorization-plan')
  @OrgRoute()
  memberPlan(
    @CurrentOrg() org: OrgContext,
    @Param('memberId', id) memberId: string,
  ) {
    return this.plans.memberPlanTarget(org, memberId);
  }
}
