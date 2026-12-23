import { Module } from '@nestjs/common';

import { AssetsModule } from '../assets/assets.module.js';
import { PaymentsModule } from '../payments/payments.module.js';
import { StocksModule } from '../stocks/stocks.module.js';
import { SalesController } from './sales.controller.js';
import { SalesService } from './sales.service.js';

@Module({
  imports: [AssetsModule, StocksModule, PaymentsModule],
  controllers: [SalesController],
  providers: [SalesService],
})
export class SalesModule {}
