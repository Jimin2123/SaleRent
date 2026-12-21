import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';

import { CurrentMember } from '../decorators/current-member.decorator.js';
import type { PartnerSite } from '../generated/prisma/client.js';
import { CompanyGuard } from '../guards/company.guard.js';
import type { AuthMember } from '../interfaces/auth.interface.js';
import { CreatePartnerSiteDto } from './dto/create-partner-site.dto.js';
import { UpdatePartnerSiteDto } from './dto/update-partner-site.dto.js';
import { PartnerSitesService } from './partner-sites.service.js';

// 회사 멤버 누구나 조회·등록·수정
@UseGuards(CompanyGuard)
@Controller('partners/:partnerId/sites')
export class PartnerSitesController {
  constructor(private readonly sites: PartnerSitesService) {}

  @Post()
  create(
    @CurrentMember() member: AuthMember,
    @Param('partnerId', ParseUUIDPipe) partnerId: string,
    @Body() dto: CreatePartnerSiteDto,
  ): Promise<PartnerSite> {
    return this.sites.create(member.companyId, partnerId, dto);
  }

  @Get()
  list(
    @CurrentMember() member: AuthMember,
    @Param('partnerId', ParseUUIDPipe) partnerId: string,
  ): Promise<PartnerSite[]> {
    return this.sites.list(member.companyId, partnerId);
  }

  @Patch(':id')
  update(
    @CurrentMember() member: AuthMember,
    @Param('partnerId', ParseUUIDPipe) partnerId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePartnerSiteDto,
  ): Promise<PartnerSite> {
    return this.sites.update(member.companyId, partnerId, id, dto);
  }
}
