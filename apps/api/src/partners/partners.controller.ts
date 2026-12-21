import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';

import { CurrentMember } from '../decorators/current-member.decorator.js';
import { Roles } from '../decorators/roles.decorator.js';
import type { Partner } from '../generated/prisma/client.js';
import { CompanyGuard } from '../guards/company.guard.js';
import type { AuthMember } from '../interfaces/auth.interface.js';
import type { PartnerDetail, PartnerDuplicate, PartnerList } from '../interfaces/partner.interface.js';
import { CreatePartnerDto } from './dto/create-partner.dto.js';
import { FindDuplicatesDto } from './dto/find-duplicates.dto.js';
import { ListPartnersDto } from './dto/list-partners.dto.js';
import { UpdatePartnerStatusDto } from './dto/update-partner-status.dto.js';
import { UpdatePartnerDto } from './dto/update-partner.dto.js';
import { PartnersService } from './partners.service.js';

// 조회·등록·수정은 회사 멤버 누구나, 상태 변경(거래중지·폐업·재개)은 매니저 이상
@UseGuards(CompanyGuard)
@Controller('partners')
export class PartnersController {
  constructor(private readonly partners: PartnersService) {}

  @Post()
  create(@CurrentMember() member: AuthMember, @Body() dto: CreatePartnerDto): Promise<PartnerDetail> {
    return this.partners.create(member.companyId, dto);
  }

  @Get()
  list(@CurrentMember() member: AuthMember, @Query() query: ListPartnersDto): Promise<PartnerList> {
    return this.partners.list(member.companyId, query);
  }

  // 등록은 막지 않고 화면에서 경고만 띄우는 데 쓴다. :id보다 먼저 둔다
  @Get('duplicates')
  findDuplicates(@CurrentMember() member: AuthMember, @Query() query: FindDuplicatesDto): Promise<PartnerDuplicate[]> {
    return this.partners.findDuplicates(member.companyId, query.businessRegistrationNo);
  }

  @Get(':id')
  get(@CurrentMember() member: AuthMember, @Param('id', ParseUUIDPipe) id: string): Promise<PartnerDetail> {
    return this.partners.get(member.companyId, id);
  }

  @Patch(':id')
  update(
    @CurrentMember() member: AuthMember,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePartnerDto,
  ): Promise<Partner> {
    return this.partners.update(member.companyId, id, dto);
  }

  @Roles('MANAGER')
  @Patch(':id/status')
  updateStatus(
    @CurrentMember() member: AuthMember,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePartnerStatusDto,
  ): Promise<Partner> {
    return this.partners.updateStatus(member.companyId, id, dto.status);
  }
}
