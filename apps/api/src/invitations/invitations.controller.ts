import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';

import { CurrentMember } from '../decorators/current-member.decorator.js';
import { Roles } from '../decorators/roles.decorator.js';
import { CompanyGuard } from '../guards/company.guard.js';
import type { AuthMember } from '../interfaces/auth.interface.js';
import type { InvitationItem } from '../interfaces/invitation.interface.js';
import { CreateInvitationDto } from './dto/create-invitation.dto.js';
import { InvitationsService } from './invitations.service.js';

// 회사의 직원 초대 관리는 매니저 이상
@Roles('MANAGER')
@UseGuards(CompanyGuard)
@Controller('invitations')
export class InvitationsController {
  constructor(private readonly invitations: InvitationsService) {}

  @Post()
  create(@CurrentMember() member: AuthMember, @Body() dto: CreateInvitationDto): Promise<InvitationItem> {
    return this.invitations.create(member, dto);
  }

  @Get()
  list(@CurrentMember() member: AuthMember): Promise<InvitationItem[]> {
    return this.invitations.list(member.companyId);
  }

  @Post(':id/resend')
  @HttpCode(200)
  resend(@CurrentMember() member: AuthMember, @Param('id', ParseUUIDPipe) id: string): Promise<InvitationItem> {
    return this.invitations.resend(member.companyId, id);
  }

  @Post(':id/cancel')
  @HttpCode(204)
  cancel(@CurrentMember() member: AuthMember, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.invitations.cancel(member.companyId, id);
  }
}
