import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';

import { CurrentMember } from '../decorators/current-member.decorator.js';
import { Roles } from '../decorators/roles.decorator.js';
import { CompanyGuard } from '../guards/company.guard.js';
import type { AuthMember } from '../interfaces/auth.interface.js';
import type { InspectionSettings } from '../interfaces/inspection.interface.js';
import type { BillingSettings } from '../interfaces/rental-invoice.interface.js';
import { CompaniesService } from './companies.service.js';
import { InspectionCycleDto } from './dto/inspection-cycle.dto.js';
import { UpdateBillingSettingsDto } from './dto/update-billing-settings.dto.js';

// 지금 회사(X-Company-Id)의 설정. 조회는 회사 멤버 누구나, 변경은 매니저 이상
@UseGuards(CompanyGuard)
@Controller('company')
export class CompaniesController {
  constructor(private readonly companies: CompaniesService) {}

  @Get('billing-settings')
  getBillingSettings(@CurrentMember() member: AuthMember): Promise<BillingSettings> {
    return this.companies.getBillingSettings(member.companyId);
  }

  @Roles('MANAGER')
  @Patch('billing-settings')
  updateBillingSettings(
    @CurrentMember() member: AuthMember,
    @Body() dto: UpdateBillingSettingsDto,
  ): Promise<BillingSettings> {
    return this.companies.updateBillingSettings(member.companyId, dto);
  }

  @Get('inspection-settings')
  getInspectionSettings(@CurrentMember() member: AuthMember): Promise<InspectionSettings> {
    return this.companies.getInspectionSettings(member.companyId);
  }

  @Roles('MANAGER')
  @Patch('inspection-settings')
  updateInspectionSettings(
    @CurrentMember() member: AuthMember,
    @Body() dto: InspectionCycleDto,
  ): Promise<InspectionSettings> {
    return this.companies.updateInspectionSettings(member.companyId, dto);
  }
}
