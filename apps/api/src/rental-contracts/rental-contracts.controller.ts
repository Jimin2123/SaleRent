import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';

import { CurrentMember } from '../decorators/current-member.decorator.js';
import { CompanyGuard } from '../guards/company.guard.js';
import type { AuthMember } from '../interfaces/auth.interface.js';
import type { RentalContractDetail, RentalContractList } from '../interfaces/rental-contract.interface.js';
import { CreateRentalContractDto } from './dto/create-rental-contract.dto.js';
import { ListRentalContractsDto } from './dto/list-rental-contracts.dto.js';
import { UpdateRentalContractDto } from './dto/update-rental-contract.dto.js';
import { RentalContractsService } from './rental-contracts.service.js';

// 조회·등록과 작성 중인 계약의 수정·취소는 회사 멤버 누구나
@UseGuards(CompanyGuard)
@Controller('rental-contracts')
export class RentalContractsController {
  constructor(private readonly contracts: RentalContractsService) {}

  @Post()
  create(@CurrentMember() member: AuthMember, @Body() dto: CreateRentalContractDto): Promise<RentalContractDetail> {
    return this.contracts.create(member.companyId, dto);
  }

  @Get()
  list(@CurrentMember() member: AuthMember, @Query() query: ListRentalContractsDto): Promise<RentalContractList> {
    return this.contracts.list(member.companyId, query);
  }

  @Get(':id')
  get(@CurrentMember() member: AuthMember, @Param('id', ParseUUIDPipe) id: string): Promise<RentalContractDetail> {
    return this.contracts.get(member.companyId, id);
  }

  @Patch(':id')
  update(
    @CurrentMember() member: AuthMember,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateRentalContractDto,
  ): Promise<RentalContractDetail> {
    return this.contracts.update(member.companyId, id, dto);
  }

  @Post(':id/cancel')
  cancel(@CurrentMember() member: AuthMember, @Param('id', ParseUUIDPipe) id: string): Promise<RentalContractDetail> {
    return this.contracts.cancel(member.companyId, id);
  }
}
