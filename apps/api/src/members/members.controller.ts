import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Query, UseGuards } from '@nestjs/common';

import { CurrentMember } from '../decorators/current-member.decorator.js';
import { Roles } from '../decorators/roles.decorator.js';
import { CompanyGuard } from '../guards/company.guard.js';
import type { AuthMember } from '../interfaces/auth.interface.js';
import type { MemberItem } from '../interfaces/member.interface.js';
import { ListMembersDto } from './dto/list-members.dto.js';
import { UpdateMemberDto } from './dto/update-member.dto.js';
import { MembersService } from './members.service.js';

// 목록은 회사 멤버 누구나 (거래처 담당 직원 고르기에도 쓴다), 변경은 매니저 이상
@UseGuards(CompanyGuard)
@Controller('members')
export class MembersController {
  constructor(private readonly members: MembersService) {}

  @Get()
  list(@CurrentMember() member: AuthMember, @Query() query: ListMembersDto): Promise<MemberItem[]> {
    return this.members.list(member.companyId, query.status);
  }

  @Roles('MANAGER')
  @Patch(':id')
  update(
    @CurrentMember() member: AuthMember,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMemberDto,
  ): Promise<MemberItem> {
    return this.members.update(member, id, dto);
  }
}
