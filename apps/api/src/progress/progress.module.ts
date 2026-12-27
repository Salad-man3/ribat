import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { CoursesModule } from '../courses/courses.module';
import { ClassScopeService } from './class-scope.service';
import { ProgressController } from './progress.controller';
import { ClassKitService } from './class-kit.service';
import { CourseHalaqaWallService } from './course-halaqa-wall.service';
import { ProgressWriteAttendanceService } from './progress-write-attendance.service';
import { ProgressWriteMaterialLogService } from './progress-write-materialLog.service';
import { ProgressWriteMemorizationService } from './progress-write-memorization.service';
import { ProgressWriteMemorizationTestService } from './progress-write-memorizationTest.service';
import { ProgressWriteSupport } from './progress-write-support.service';
import { ProgressReaderService } from './progress-reader.service';
import { ProgressWriterService } from './progress-writer.service';
import { SessionWriteService } from './session-write.service';
import { RecitationKindsService } from './recitation-kinds.service';
import { PointsLedgerModule } from '../points/points-ledger.module';

/** S3: attendance, memorization, explanation logs, the class kit and offline replay. */
@Module({
  imports: [AuthModule, CoursesModule, PointsLedgerModule],
  controllers: [ProgressController],
  providers: [
    ClassScopeService,
    ProgressReaderService,
    ProgressWriterService,
    ProgressWriteSupport,
    ProgressWriteAttendanceService,
    ProgressWriteMemorizationService,
    ProgressWriteMemorizationTestService,
    ProgressWriteMaterialLogService,
    ClassKitService,
    CourseHalaqaWallService,
    SessionWriteService,
    RecitationKindsService,
  ],
  exports: [ClassScopeService, RecitationKindsService],
})
export class ProgressModule {}
