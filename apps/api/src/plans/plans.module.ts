import { Module, forwardRef } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { FamiliesModule } from '../families/families.module';
import { PlansController } from './plans.controller';
import { PlansService } from './plans.service';

@Module({
  imports: [AuthModule, forwardRef(() => FamiliesModule)],
  controllers: [PlansController],
  providers: [PlansService],
})
export class PlansModule {}
