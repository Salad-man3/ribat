import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PointsModule } from '../points/points.module';
import { StoreController } from './store.controller';
import { StoreService } from './store.service';

@Module({
  imports: [AuthModule, PointsModule],
  controllers: [StoreController],
  providers: [StoreService],
})
export class StoreModule {}
