import { Module } from '@nestjs/common';

import { RentalContractsModule } from '../rental-contracts/rental-contracts.module.js';
import { StocksModule } from '../stocks/stocks.module.js';
import { ServiceRequestsController } from './service-requests.controller.js';
import { ServiceRequestsService } from './service-requests.service.js';

@Module({
  imports: [RentalContractsModule, StocksModule],
  controllers: [ServiceRequestsController],
  providers: [ServiceRequestsService],
  exports: [ServiceRequestsService],
})
export class ServiceRequestsModule {}
