import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';

import { CurrentMember } from '../decorators/current-member.decorator.js';
import { Roles } from '../decorators/roles.decorator.js';
import type { CompanyBankAccount } from '../generated/prisma/client.js';
import { CompanyGuard } from '../guards/company.guard.js';
import type { AuthMember } from '../interfaces/auth.interface.js';
import { BankAccountsService } from './bank-accounts.service.js';
import { CreateBankAccountDto } from './dto/create-bank-account.dto.js';
import { UpdateBankAccountDto } from './dto/update-bank-account.dto.js';

// 우리 회사의 입금 계좌. 조회는 회사 멤버 누구나, 등록과 수정은 매니저 이상
@UseGuards(CompanyGuard)
@Controller('company/bank-accounts')
export class BankAccountsController {
  constructor(private readonly accounts: BankAccountsService) {}

  @Roles('MANAGER')
  @Post()
  create(@CurrentMember() member: AuthMember, @Body() dto: CreateBankAccountDto): Promise<CompanyBankAccount> {
    return this.accounts.create(member.companyId, dto);
  }

  @Get()
  list(@CurrentMember() member: AuthMember): Promise<CompanyBankAccount[]> {
    return this.accounts.list(member.companyId);
  }

  @Roles('MANAGER')
  @Patch(':id')
  update(
    @CurrentMember() member: AuthMember,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateBankAccountDto,
  ): Promise<CompanyBankAccount> {
    return this.accounts.update(member.companyId, id, dto);
  }
}
