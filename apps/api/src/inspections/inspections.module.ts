import { Module } from '@nestjs/common';

import { ServiceRequestsModule } from '../service-requests/service-requests.module.js';
import { StocksModule } from '../stocks/stocks.module.js';
import { InspectionsController } from './inspections.controller.js';
import { InspectionsService } from './inspections.service.js';

@Module({
  imports: [ServiceRequestsModule, StocksModule],
  controllers: [InspectionsController],
  providers: [InspectionsService],
})
export class InspectionsModule {}
