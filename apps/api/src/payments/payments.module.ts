import { Module } from '@nestjs/common';

import { PaymentsController } from './payments.controller.js';
import { PaymentsService } from './payments.service.js';
import { ReceivablesController } from './receivables.controller.js';
import { ReceivablesService } from './receivables.service.js';

@Module({
  controllers: [PaymentsController, ReceivablesController],
  providers: [PaymentsService, ReceivablesService],
  // 판매하면서 바로 받은 돈을 기록할 때 쓴다
  exports: [PaymentsService],
})
export class PaymentsModule {}
