import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';

import { CurrentMember } from '../decorators/current-member.decorator.js';
import type { PartnerContact } from '../generated/prisma/client.js';
import { CompanyGuard } from '../guards/company.guard.js';
import type { AuthMember } from '../interfaces/auth.interface.js';
import { CreatePartnerContactDto } from './dto/create-partner-contact.dto.js';
import { UpdatePartnerContactDto } from './dto/update-partner-contact.dto.js';
import { PartnerContactsService } from './partner-contacts.service.js';

// 회사 멤버 누구나 조회·등록·수정
@UseGuards(CompanyGuard)
@Controller('partners/:partnerId/contacts')
export class PartnerContactsController {
  constructor(private readonly contacts: PartnerContactsService) {}

  @Post()
  create(
    @CurrentMember() member: AuthMember,
    @Param('partnerId', ParseUUIDPipe) partnerId: string,
    @Body() dto: CreatePartnerContactDto,
  ): Promise<PartnerContact> {
    return this.contacts.create(member.companyId, partnerId, dto);
  }

  @Get()
  list(
    @CurrentMember() member: AuthMember,
    @Param('partnerId', ParseUUIDPipe) partnerId: string,
  ): Promise<PartnerContact[]> {
    return this.contacts.list(member.companyId, partnerId);
  }

  @Patch(':id')
  update(
    @CurrentMember() member: AuthMember,
    @Param('partnerId', ParseUUIDPipe) partnerId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePartnerContactDto,
  ): Promise<PartnerContact> {
    return this.contacts.update(member.companyId, partnerId, id, dto);
  }
}
