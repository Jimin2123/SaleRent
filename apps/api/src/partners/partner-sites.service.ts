import { Injectable, NotFoundException } from '@nestjs/common';

import type { PartnerSite } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreatePartnerSiteDto } from './dto/create-partner-site.dto.js';
import { UpdatePartnerSiteDto } from './dto/update-partner-site.dto.js';
import { PartnersService } from './partners.service.js';

// 거래처의 설치·배송 장소. 거래처가 이 회사 것인지 먼저 확인하고, 아니면 404
@Injectable()
export class PartnerSitesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly partners: PartnersService,
  ) {}

  async create(companyId: string, partnerId: string, dto: CreatePartnerSiteDto): Promise<PartnerSite> {
    await this.partners.findOwn(companyId, partnerId);
    return this.prisma.partnerSite.create({ data: { ...dto, companyId, partnerId } });
  }

  // 등록 순. 비활성도 포함한다
  async list(companyId: string, partnerId: string): Promise<PartnerSite[]> {
    await this.partners.findOwn(companyId, partnerId);
    return this.prisma.partnerSite.findMany({ where: { partnerId }, orderBy: { createdAt: 'asc' } });
  }

  async update(companyId: string, partnerId: string, id: string, dto: UpdatePartnerSiteDto): Promise<PartnerSite> {
    await this.partners.findOwn(companyId, partnerId);
    const site = await this.prisma.partnerSite.findFirst({ where: { id, partnerId }, select: { id: true } });
    if (!site) throw new NotFoundException('장소를 찾을 수 없습니다');
    return this.prisma.partnerSite.update({ where: { id }, data: dto });
  }
}
