import { Controller, Get, Param } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { PointsService } from './points.service';

@Controller('public/tv')
export class PublicTvController {
  constructor(private readonly points: PointsService) {}

  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Get(':code')
  board(@Param('code') code: string) {
    return this.points.publicTvBoard(code);
  }
}
