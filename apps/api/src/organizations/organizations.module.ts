import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { StatsJobsModule } from '../stats/stats-jobs.module';
import { OrgHolidaysController } from './org-holidays.controller';
import { OrgHolidaysService } from './org-holidays.service';
import { OrganizationsController } from './organizations.controller';
import { OrganizationsService } from './organizations.service';

@Module({
  imports: [AuthModule, StatsJobsModule],
  controllers: [OrganizationsController, OrgHolidaysController],
  providers: [OrganizationsService, OrgHolidaysService],
  exports: [OrganizationsService],
})
export class OrganizationsModule {}
