import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';

import { InspectionCycleDto } from '../companies/dto/inspection-cycle.dto.js';
import { ProrationMethodDto } from '../companies/dto/proration-method.dto.js';
import { CurrentMember } from '../decorators/current-member.decorator.js';
import { Roles } from '../decorators/roles.decorator.js';
import { CompanyGuard } from '../guards/company.guard.js';
import type { AuthMember } from '../interfaces/auth.interface.js';
import type { RentalContractDetail, RentalContractList } from '../interfaces/rental-contract.interface.js';
import { CancelDispatchDto } from './dto/cancel-dispatch.dto.js';
import { ChangeFeesDto } from './dto/change-fees.dto.js';
import { CreateRentalContractDto } from './dto/create-rental-contract.dto.js';
import { ExtendContractDto } from './dto/extend-contract.dto.js';
import { ListRentalContractsDto } from './dto/list-rental-contracts.dto.js';
import { MoveItemsDto } from './dto/move-items.dto.js';
import { ReplaceItemDto } from './dto/replace-item.dto.js';
import { TerminateContractDto } from './dto/terminate-contract.dto.js';
import { UpdateRentalContractDto } from './dto/update-rental-contract.dto.js';
import { RentalContractsService } from './rental-contracts.service.js';
import { RentalDispatchService } from './rental-dispatch.service.js';
import { RentalTermsService } from './rental-terms.service.js';

// 조회·등록, 작성 중인 계약의 수정·취소, 출고·반납·교체는 회사 멤버 누구나
// 출고 취소, 해지, 연장, 요금과 계산 방식 변경은 매니저 이상. 재계약은 이전 계약을 적어 새로 등록한다
@UseGuards(CompanyGuard)
@Controller('rental-contracts')
export class RentalContractsController {
  constructor(
    private readonly contracts: RentalContractsService,
    private readonly dispatches: RentalDispatchService,
    private readonly terms: RentalTermsService,
  ) {}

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

  @Post(':id/dispatch')
  dispatch(
    @CurrentMember() member: AuthMember,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: MoveItemsDto,
  ): Promise<RentalContractDetail> {
    return this.dispatches.dispatch(member, id, dto);
  }

  @Post(':id/return')
  return(
    @CurrentMember() member: AuthMember,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: MoveItemsDto,
  ): Promise<RentalContractDetail> {
    return this.dispatches.return(member, id, dto);
  }

  @Roles('MANAGER')
  @Post(':id/terminate')
  terminate(
    @CurrentMember() member: AuthMember,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TerminateContractDto,
  ): Promise<RentalContractDetail> {
    return this.dispatches.terminate(member, id, dto);
  }

  @Roles('MANAGER')
  @Post(':id/extend')
  extend(
    @CurrentMember() member: AuthMember,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ExtendContractDto,
  ): Promise<RentalContractDetail> {
    return this.terms.extend(member.companyId, id, dto);
  }

  @Roles('MANAGER')
  @Post(':id/fees')
  changeFees(
    @CurrentMember() member: AuthMember,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ChangeFeesDto,
  ): Promise<RentalContractDetail> {
    return this.terms.changeFees(member, id, dto);
  }

  @Roles('MANAGER')
  @Post(':id/proration-method')
  changeProration(
    @CurrentMember() member: AuthMember,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ProrationMethodDto,
  ): Promise<RentalContractDetail> {
    return this.terms.changeProration(member.companyId, id, dto);
  }

  @Roles('MANAGER')
  @Post(':id/inspection-cycle')
  changeInspectionCycle(
    @CurrentMember() member: AuthMember,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: InspectionCycleDto,
  ): Promise<RentalContractDetail> {
    return this.terms.changeInspectionCycle(member.companyId, id, dto);
  }

  @Post(':id/items/:itemId/replace')
  replace(
    @CurrentMember() member: AuthMember,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() dto: ReplaceItemDto,
  ): Promise<RentalContractDetail> {
    return this.dispatches.replace(member, id, itemId, dto);
  }

  @Roles('MANAGER')
  @Post(':id/items/:itemId/cancel-dispatch')
  cancelDispatch(
    @CurrentMember() member: AuthMember,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() dto: CancelDispatchDto,
  ): Promise<RentalContractDetail> {
    return this.dispatches.cancelDispatch(member, id, itemId, dto);
  }
}
