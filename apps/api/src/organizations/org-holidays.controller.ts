import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import {
  CreateOrgHolidaySchema,
  type CreateOrgHolidayInput,
} from '@ribat/shared';
import {
  CurrentOrg,
  OrgRoute,
  type OrgContext,
} from '../auth/org-context.guard';
import { createZodValidationPipe } from '../common/zod-validation.pipe';
import { OrgHolidaysService } from './org-holidays.service';

@Controller()
export class OrgHolidaysController {
  constructor(private readonly holidays: OrgHolidaysService) {}

  @Get('org-holidays')
  @OrgRoute('organization.manage')
  list(@CurrentOrg() org: OrgContext) {
    return this.holidays.list(org);
  }

  @Post('org-holidays')
  @OrgRoute('organization.manage')
  create(
    @CurrentOrg() org: OrgContext,
    @Body(createZodValidationPipe(CreateOrgHolidaySchema))
    body: CreateOrgHolidayInput,
  ) {
    return this.holidays.create(org, body);
  }

  @Delete('org-holidays/:id')
  @OrgRoute('organization.manage')
  delete(
    @CurrentOrg() org: OrgContext,
    @Param('id', ParseUUIDPipe) holidayId: string,
  ) {
    return this.holidays.delete(org, holidayId);
  }
}
