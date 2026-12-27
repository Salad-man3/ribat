import { Module } from '@nestjs/common';
import { PointsLedgerService } from './points-ledger.service';

/** Separate from PointsModule so ProgressModule can award points without an import cycle. */
@Module({
  providers: [PointsLedgerService],
  exports: [PointsLedgerService],
})
export class PointsLedgerModule {}
