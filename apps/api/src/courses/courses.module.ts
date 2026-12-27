import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { CustomFieldsModule } from '../custom-fields/custom-fields.module';
import { MaterialsModule } from '../materials/materials.module';
import { CourseAccessService } from './course-access.service';
import { CoursesController } from './courses.controller';
import { CourseMaterialsService } from './course-materials.service';
import { CourseTeachersService } from './course-teachers.service';
import { CoursesService } from './courses.service';
import { EnrollmentsController } from './enrollments.controller';
import { StaffPlacementController } from './staff-placement.controller';
import { EnrollmentsService } from './enrollments.service';
import { GroupsController } from './groups.controller';
import { GroupsService } from './groups.service';
import { ScheduleController } from './schedule.controller';
import { ScheduleService } from './schedule.service';
import { DoroosController } from './doroos.controller';
import { DoroosService } from './doroos.service';
import { SessionConflictsService } from './session-conflicts.service';
import { SessionGeneratorService } from './session-generator.service';

@Module({
  imports: [AuthModule, MaterialsModule, CustomFieldsModule],
  controllers: [
    CoursesController,
    EnrollmentsController,
    StaffPlacementController,
    GroupsController,
    ScheduleController,
    DoroosController,
  ],
  providers: [
    CourseAccessService,
    CoursesService,
    CourseMaterialsService,
    CourseTeachersService,
    EnrollmentsService,
    GroupsService,
    ScheduleService,
    SessionGeneratorService,
    DoroosService,
    SessionConflictsService,
  ],
  exports: [
    SessionGeneratorService,
    CourseAccessService,
    SessionConflictsService,
  ],
})
export class CoursesModule {}
