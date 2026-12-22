import { Module } from '@nestjs/common';

import { RentalInvoicesController } from './rental-invoices.controller.js';
import { RentalInvoicesService } from './rental-invoices.service.js';

@Module({
  controllers: [RentalInvoicesController],
  providers: [RentalInvoicesService],
})
export class RentalInvoicesModule {}
