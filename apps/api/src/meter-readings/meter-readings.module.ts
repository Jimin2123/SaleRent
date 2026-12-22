import { Module } from '@nestjs/common';

import { MeterReadingsController } from './meter-readings.controller.js';
import { MeterReadingsService } from './meter-readings.service.js';

@Module({
  controllers: [MeterReadingsController],
  providers: [MeterReadingsService],
})
export class MeterReadingsModule {}
