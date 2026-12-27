import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PointsController } from './points.controller';
import { PointsLedgerModule } from './points-ledger.module';
import { PointsService } from './points.service';
import { PublicTvController } from './public-tv.controller';

@Module({
  imports: [AuthModule, PointsLedgerModule],
  controllers: [PointsController, PublicTvController],
  providers: [PointsService],
  exports: [PointsService, PointsLedgerModule],
})
export class PointsModule {}
