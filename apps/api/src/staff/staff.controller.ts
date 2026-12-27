import { Controller, Get, Query } from '@nestjs/common';
import {
  CurrentOrg,
  OrgRoute,
  type OrgContext,
} from '../auth/org-context.guard';
import { StaffService } from './staff.service';

@Controller()
export class StaffController {
  constructor(private readonly staff: StaffService) {}

  @Get('staff/decisions')
  @OrgRoute('memberships.manage')
  decisions(@CurrentOrg() org: OrgContext) {
    return this.staff.staffDecisions(org);
  }

  @Get('staff/home-dashboard')
  @OrgRoute('courses.manage')
  homeDashboard(
    @CurrentOrg() org: OrgContext,
    @Query('days') daysRaw?: string,
  ) {
    const days = daysRaw === '30' ? 30 : 7;
    return this.staff.staffHomeDashboard(org, days);
  }

  @Get('staff/search')
  @OrgRoute('courses.manage')
  search(@CurrentOrg() org: OrgContext, @Query('q') q = '') {
    return this.staff.staffSearch(org, q);
  }
}
