import { Injectable } from '@nestjs/common';

import type { BillingSettings } from '../interfaces/rental-invoice.interface.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { UpdateBillingSettingsDto } from './dto/update-billing-settings.dto.js';

@Injectable()
export class CompaniesService {
  private static readonly BILLING_SELECT = { prorationMethod: true, paymentDueMonth: true };

  constructor(private readonly prisma: PrismaService) {}

  getBillingSettings(companyId: string): Promise<BillingSettings> {
    return this.prisma.company.findUniqueOrThrow({
      where: { id: companyId },
      select: CompaniesService.BILLING_SELECT,
    });
  }

  // 계산 방식은 새로 등록하는 계약부터, 결제 기한은 새로 확정하는 청구서부터 쓴다
  updateBillingSettings(companyId: string, dto: UpdateBillingSettingsDto): Promise<BillingSettings> {
    return this.prisma.company.update({
      where: { id: companyId },
      data: dto,
      select: CompaniesService.BILLING_SELECT,
    });
  }
}
