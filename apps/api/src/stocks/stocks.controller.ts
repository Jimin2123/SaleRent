import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';

import { CurrentMember } from '../decorators/current-member.decorator.js';
import { Roles } from '../decorators/roles.decorator.js';
import { CompanyGuard } from '../guards/company.guard.js';
import type { AuthMember } from '../interfaces/auth.interface.js';
import type { StockItem, StockList, StockMovementList } from '../interfaces/stock.interface.js';
import { AdjustStockDto } from './dto/adjust-stock.dto.js';
import { ListMovementsDto } from './dto/list-movements.dto.js';
import { ListStocksDto } from './dto/list-stocks.dto.js';
import { ReceiveStockDto } from './dto/receive-stock.dto.js';
import { StocksService } from './stocks.service.js';

// 재고는 품목 id로 찾는다. 조회와 입고는 회사 멤버 누구나, 조정·폐기는 매니저 이상
@UseGuards(CompanyGuard)
@Controller('stocks')
export class StocksController {
  constructor(private readonly stocks: StocksService) {}

  @Get()
  list(@CurrentMember() member: AuthMember, @Query() query: ListStocksDto): Promise<StockList> {
    return this.stocks.list(member.companyId, query);
  }

  @Get(':productId')
  get(@CurrentMember() member: AuthMember, @Param('productId', ParseUUIDPipe) productId: string): Promise<StockItem> {
    return this.stocks.get(member.companyId, productId);
  }

  @Post(':productId/receipts')
  receive(
    @CurrentMember() member: AuthMember,
    @Param('productId', ParseUUIDPipe) productId: string,
    @Body() dto: ReceiveStockDto,
  ): Promise<StockItem> {
    return this.stocks.receive(member, productId, dto);
  }

  @Roles('MANAGER')
  @Post(':productId/adjustments')
  adjust(
    @CurrentMember() member: AuthMember,
    @Param('productId', ParseUUIDPipe) productId: string,
    @Body() dto: AdjustStockDto,
  ): Promise<StockItem> {
    return this.stocks.adjust(member, productId, dto);
  }

  @Get(':productId/movements')
  movements(
    @CurrentMember() member: AuthMember,
    @Param('productId', ParseUUIDPipe) productId: string,
    @Query() query: ListMovementsDto,
  ): Promise<StockMovementList> {
    return this.stocks.movements(member.companyId, productId, query);
  }
}
