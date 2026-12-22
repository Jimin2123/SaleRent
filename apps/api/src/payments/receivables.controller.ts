import { Controller, Get, Param, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';

import { CurrentMember } from '../decorators/current-member.decorator.js';
import { CompanyGuard } from '../guards/company.guard.js';
import type { AuthMember } from '../interfaces/auth.interface.js';
import type { ReceivableDetail, ReceivableList } from '../interfaces/receivable.interface.js';
import { ListReceivablesDto } from './dto/list-receivables.dto.js';
import { ReceivablesService } from './receivables.service.js';

// 거래처별로 아직 받지 못한 돈. 회사 멤버 누구나 조회
@UseGuards(CompanyGuard)
@Controller('receivables')
export class ReceivablesController {
  constructor(private readonly receivables: ReceivablesService) {}

  @Get()
  list(@CurrentMember() member: AuthMember, @Query() query: ListReceivablesDto): Promise<ReceivableList> {
    return this.receivables.list(member.companyId, query);
  }

  @Get(':partnerId')
  get(
    @CurrentMember() member: AuthMember,
    @Param('partnerId', ParseUUIDPipe) partnerId: string,
  ): Promise<ReceivableDetail> {
    return this.receivables.get(member.companyId, partnerId);
  }
}
