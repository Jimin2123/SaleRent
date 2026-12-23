import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';

import { CurrentMember } from '../decorators/current-member.decorator.js';
import { Roles } from '../decorators/roles.decorator.js';
import { CompanyGuard } from '../guards/company.guard.js';
import type { AuthMember } from '../interfaces/auth.interface.js';
import type { SaleDetail, SaleList, SellableList } from '../interfaces/sale.interface.js';
import { CreateSaleDto } from './dto/create-sale.dto.js';
import { ListSalesDto } from './dto/list-sales.dto.js';
import { ListSellablesDto } from './dto/list-sellables.dto.js';
import { ShipSaleDto } from './dto/ship-sale.dto.js';
import { SalesService } from './sales.service.js';

// 조회·등록·출고는 회사 멤버 누구나, 취소는 매니저 이상
@UseGuards(CompanyGuard)
@Controller('sales')
export class SalesController {
  constructor(private readonly sales: SalesService) {}

  @Post()
  create(@CurrentMember() member: AuthMember, @Body() dto: CreateSaleDto): Promise<SaleDetail> {
    return this.sales.create(member, dto);
  }

  @Get()
  list(@CurrentMember() member: AuthMember, @Query() query: ListSalesDto): Promise<SaleList> {
    return this.sales.list(member.companyId, query);
  }

  // 판매할 때 고를 품목과 장비. ':id'보다 먼저 두어야 한다
  @Get('sellables')
  sellables(@CurrentMember() member: AuthMember, @Query() query: ListSellablesDto): Promise<SellableList> {
    return this.sales.sellables(member.companyId, query);
  }

  @Get(':id')
  get(@CurrentMember() member: AuthMember, @Param('id', ParseUUIDPipe) id: string): Promise<SaleDetail> {
    return this.sales.get(member.companyId, id);
  }

  @Post(':id/ship')
  @HttpCode(200)
  ship(
    @CurrentMember() member: AuthMember,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ShipSaleDto,
  ): Promise<SaleDetail> {
    return this.sales.ship(member, id, dto);
  }

  @Roles('MANAGER')
  @Post(':id/cancel')
  @HttpCode(200)
  cancel(@CurrentMember() member: AuthMember, @Param('id', ParseUUIDPipe) id: string): Promise<SaleDetail> {
    return this.sales.cancel(member, id);
  }
}
