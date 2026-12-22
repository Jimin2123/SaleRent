import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';

import { CurrentMember } from '../decorators/current-member.decorator.js';
import { CompanyGuard } from '../guards/company.guard.js';
import type { AuthMember } from '../interfaces/auth.interface.js';
import type { PaymentItem, PaymentList } from '../interfaces/payment.interface.js';
import { CreatePaymentDto } from './dto/create-payment.dto.js';
import { ListPaymentsDto } from './dto/list-payments.dto.js';
import { PaymentsService } from './payments.service.js';

// 거래처에게 받은 돈. 조회와 기록은 회사 멤버 누구나
@UseGuards(CompanyGuard)
@Controller('payments')
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Post()
  create(@CurrentMember() member: AuthMember, @Body() dto: CreatePaymentDto): Promise<PaymentItem> {
    return this.payments.create(member, dto);
  }

  @Get()
  list(@CurrentMember() member: AuthMember, @Query() query: ListPaymentsDto): Promise<PaymentList> {
    return this.payments.list(member.companyId, query);
  }
}
