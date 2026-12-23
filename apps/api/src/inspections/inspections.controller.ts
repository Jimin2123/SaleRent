import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';

import { CurrentMember } from '../decorators/current-member.decorator.js';
import { CompanyGuard } from '../guards/company.guard.js';
import type { AuthMember } from '../interfaces/auth.interface.js';
import type { DueInspectionList, InspectionItem, InspectionList } from '../interfaces/inspection.interface.js';
import { CreateInspectionDto } from './dto/create-inspection.dto.js';
import { ListDueInspectionsDto } from './dto/list-due-inspections.dto.js';
import { ListInspectionsDto } from './dto/list-inspections.dto.js';
import { InspectionsService } from './inspections.service.js';

// 정기점검할 곳과 점검 기록. 회사 멤버 누구나
@UseGuards(CompanyGuard)
@Controller('inspections')
export class InspectionsController {
  constructor(private readonly inspections: InspectionsService) {}

  @Post()
  create(@CurrentMember() member: AuthMember, @Body() dto: CreateInspectionDto): Promise<InspectionItem> {
    return this.inspections.create(member, dto);
  }

  @Get()
  list(@CurrentMember() member: AuthMember, @Query() query: ListInspectionsDto): Promise<InspectionList> {
    return this.inspections.list(member.companyId, query);
  }

  // 점검하러 갈 계약
  @Get('due')
  listDue(@CurrentMember() member: AuthMember, @Query() query: ListDueInspectionsDto): Promise<DueInspectionList> {
    return this.inspections.listDue(member.companyId, query);
  }

  // 잘못 적은 점검 기록은 지우고 다시 적는다. 쓴 소모품은 재고로 돌아오고, 함께 만든 AS는 남는다
  @Delete(':id')
  @HttpCode(204)
  remove(@CurrentMember() member: AuthMember, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.inspections.remove(member, id);
  }
}
