import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  CreatePointEntrySchema,
  CreateTvDisplaySchema,
  type CreatePointEntryInput,
  type CreateTvDisplayInput,
} from '@ribat/shared';
import {
  CurrentOrg,
  OrgRoute,
  type OrgContext,
} from '../auth/org-context.guard';
import { createZodValidationPipe } from '../common/zod-validation.pipe';
import { PointsService } from './points.service';

const id = new ParseUUIDPipe();

@Controller()
export class PointsController {
  constructor(private readonly points: PointsService) {}

  @Get('point-activities')
  @OrgRoute('organization.manage')
  listActivities(@CurrentOrg() org: OrgContext) {
    return this.points.listPointActivities(org);
  }

  @Post('point-entries')
  @OrgRoute('organization.manage')
  pointEntry(
    @CurrentOrg() org: OrgContext,
    @Body(createZodValidationPipe(CreatePointEntrySchema))
    body: CreatePointEntryInput,
  ) {
    return this.points.manualPointEntry(org, body);
  }

  @Get('members/:memberId/points')
  @OrgRoute('members.manage')
  memberPoints(
    @CurrentOrg() org: OrgContext,
    @Param('memberId', id) memberId: string,
  ) {
    return this.points.memberPoints(org, memberId);
  }

  @Get('leaderboard')
  @OrgRoute('courses.manage')
  leaderboard(
    @CurrentOrg() org: OrgContext,
    @Query('courseId') courseId?: string,
  ) {
    return this.points.leaderboard(org, courseId);
  }

  @Get('tv-displays')
  @OrgRoute('organization.manage')
  tvList(@CurrentOrg() org: OrgContext) {
    return this.points.listTvDisplays(org);
  }

  @Post('tv-displays')
  @OrgRoute('organization.manage')
  tvCreate(
    @CurrentOrg() org: OrgContext,
    @Body(createZodValidationPipe(CreateTvDisplaySchema))
    body: CreateTvDisplayInput,
  ) {
    return this.points.createTvDisplay(org, body.name);
  }
}
