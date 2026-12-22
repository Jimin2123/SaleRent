import { Module } from '@nestjs/common';

import { AssetsModule } from '../assets/assets.module.js';
import { RentalContractsController } from './rental-contracts.controller.js';
import { RentalContractsService } from './rental-contracts.service.js';
import { RentalDispatchService } from './rental-dispatch.service.js';
import { RentalTermsService } from './rental-terms.service.js';

@Module({
  imports: [AssetsModule],
  controllers: [RentalContractsController],
  providers: [RentalContractsService, RentalDispatchService, RentalTermsService],
})
export class RentalContractsModule {}
