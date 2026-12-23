import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Query, UseGuards } from '@nestjs/common';

import { CurrentMember } from '../decorators/current-member.decorator.js';
import { Roles } from '../decorators/roles.decorator.js';
import { CompanyGuard } from '../guards/company.guard.js';
import type { AuthMember } from '../interfaces/auth.interface.js';
import type { PaymentItem, PaymentList } from '../interfaces/payment.interface.js';
import { CreatePaymentDto } from './dto/create-payment.dto.js';
import { ListPaymentsDto } from './dto/list-payments.dto.js';
import { PaymentAllocationsDto } from './dto/payment-allocations.dto.js';
import { PaymentsService } from './payments.service.js';

// 거래처에게 받은 돈. 조회와 기록, 어느 청구서와 판매에 쓸지 바꾸는 일은 회사 멤버 누구나, 취소는 매니저 이상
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

  // 어느 청구서와 판매에 쓸지 통째로 바꾼다
  @Put(':id/allocations')
  reallocate(
    @CurrentMember() member: AuthMember,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PaymentAllocationsDto,
  ): Promise<PaymentItem> {
    return this.payments.reallocate(member.companyId, id, dto);
  }

  @Roles('MANAGER')
  @Post(':id/cancel')
  @HttpCode(200)
  cancel(@CurrentMember() member: AuthMember, @Param('id', ParseUUIDPipe) id: string): Promise<PaymentItem> {
    return this.payments.cancel(member, id);
  }
}
