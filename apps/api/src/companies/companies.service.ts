import { Injectable } from '@nestjs/common';

import type { BillingSettings } from '../interfaces/rental-invoice.interface.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ProrationMethodDto } from './dto/proration-method.dto.js';

@Injectable()
export class CompaniesService {
  private static readonly BILLING_SELECT = { prorationMethod: true };

  constructor(private readonly prisma: PrismaService) {}

  getBillingSettings(companyId: string): Promise<BillingSettings> {
    return this.prisma.company.findUniqueOrThrow({
      where: { id: companyId },
      select: CompaniesService.BILLING_SELECT,
    });
  }

  // 새로 등록하는 계약부터 쓴다. 이미 있는 계약은 바뀌지 않는다
  updateBillingSettings(companyId: string, dto: ProrationMethodDto): Promise<BillingSettings> {
    return this.prisma.company.update({
      where: { id: companyId },
      data: { prorationMethod: dto.prorationMethod },
      select: CompaniesService.BILLING_SELECT,
    });
  }
}
