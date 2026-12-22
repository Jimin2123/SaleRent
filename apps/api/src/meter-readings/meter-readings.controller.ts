import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';

import { CurrentMember } from '../decorators/current-member.decorator.js';
import { CompanyGuard } from '../guards/company.guard.js';
import type { AuthMember } from '../interfaces/auth.interface.js';
import type { MeterReadingList } from '../interfaces/meter-reading.interface.js';
import { ListMeterReadingsDto } from './dto/list-meter-readings.dto.js';
import { SaveMeterReadingsDto } from './dto/save-meter-readings.dto.js';
import { MeterReadingsService } from './meter-readings.service.js';

// 월 검침. 조회·입력·삭제 모두 회사 멤버 누구나
@UseGuards(CompanyGuard)
@Controller('meter-readings')
export class MeterReadingsController {
  constructor(private readonly readings: MeterReadingsService) {}

  @Get()
  list(@CurrentMember() member: AuthMember, @Query() query: ListMeterReadingsDto): Promise<MeterReadingList> {
    return this.readings.list(member.companyId, query);
  }

  @Post()
  @HttpCode(204)
  save(@CurrentMember() member: AuthMember, @Body() dto: SaveMeterReadingsDto): Promise<void> {
    return this.readings.save(member, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@CurrentMember() member: AuthMember, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.readings.remove(member.companyId, id);
  }
}
