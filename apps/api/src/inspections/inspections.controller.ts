import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';

import { CurrentMember } from '../decorators/current-member.decorator.js';
import { CompanyGuard } from '../guards/company.guard.js';
import type { AuthMember } from '../interfaces/auth.interface.js';
import type { InspectionItem, InspectionList } from '../interfaces/inspection.interface.js';
import { CreateInspectionDto } from './dto/create-inspection.dto.js';
import { ListInspectionsDto } from './dto/list-inspections.dto.js';
import { InspectionsService } from './inspections.service.js';

// 정기점검 기록. 회사 멤버 누구나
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

  // 잘못 적은 점검 기록은 지우고 다시 적는다
  @Delete(':id')
  @HttpCode(204)
  remove(@CurrentMember() member: AuthMember, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.inspections.remove(member.companyId, id);
  }
}
