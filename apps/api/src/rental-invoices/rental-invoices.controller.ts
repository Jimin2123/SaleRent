import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';

import { CurrentMember } from '../decorators/current-member.decorator.js';
import { Roles } from '../decorators/roles.decorator.js';
import { CompanyGuard } from '../guards/company.guard.js';
import type { AuthMember } from '../interfaces/auth.interface.js';
import type { RentalInvoiceDetail, RentalInvoiceList } from '../interfaces/rental-invoice.interface.js';
import { ConfirmInvoicesDto } from './dto/confirm-invoices.dto.js';
import { InvoiceMonthDto } from './dto/invoice-month.dto.js';
import { ListRentalInvoicesDto } from './dto/list-rental-invoices.dto.js';
import { RentalInvoicesService } from './rental-invoices.service.js';

// 거래처별 월 청구서. 조회는 회사 멤버 누구나, 확정과 확정 취소는 매니저 이상
@UseGuards(CompanyGuard)
@Controller('rental-invoices')
export class RentalInvoicesController {
  constructor(private readonly invoices: RentalInvoicesService) {}

  @Get()
  list(@CurrentMember() member: AuthMember, @Query() query: ListRentalInvoicesDto): Promise<RentalInvoiceList> {
    return this.invoices.list(member.companyId, query);
  }

  @Roles('MANAGER')
  @Post('confirm')
  @HttpCode(204)
  confirm(@CurrentMember() member: AuthMember, @Body() dto: ConfirmInvoicesDto): Promise<void> {
    return this.invoices.confirm(member, dto);
  }

  // 확정하기 전에는 청구서 id가 없어 거래처와 달로 찾는다
  @Get(':partnerId')
  get(
    @CurrentMember() member: AuthMember,
    @Param('partnerId', ParseUUIDPipe) partnerId: string,
    @Query() query: InvoiceMonthDto,
  ): Promise<RentalInvoiceDetail> {
    return this.invoices.get(member.companyId, partnerId, query.month);
  }

  @Roles('MANAGER')
  @Post(':partnerId/cancel')
  @HttpCode(204)
  cancel(
    @CurrentMember() member: AuthMember,
    @Param('partnerId', ParseUUIDPipe) partnerId: string,
    @Body() dto: InvoiceMonthDto,
  ): Promise<void> {
    return this.invoices.cancel(member.companyId, partnerId, dto.month);
  }
}
