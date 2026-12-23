import { Module } from '@nestjs/common';

import { StocksController } from './stocks.controller.js';
import { StocksService } from './stocks.service.js';

@Module({
  controllers: [StocksController],
  providers: [StocksService],
  // 판매를 출고하거나 취소할 때 쓴다
  exports: [StocksService],
})
export class StocksModule {}
