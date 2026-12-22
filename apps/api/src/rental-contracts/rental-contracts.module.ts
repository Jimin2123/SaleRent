import { Module } from '@nestjs/common';

import { RentalContractsController } from './rental-contracts.controller.js';
import { RentalContractsService } from './rental-contracts.service.js';

@Module({
  controllers: [RentalContractsController],
  providers: [RentalContractsService],
})
export class RentalContractsModule {}
