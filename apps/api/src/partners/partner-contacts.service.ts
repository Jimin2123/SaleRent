import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';

import type { PartnerContact, Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { isUniqueViolation } from '../utils/prisma.util.js';
import { CreatePartnerContactDto } from './dto/create-partner-contact.dto.js';
import { UpdatePartnerContactDto } from './dto/update-partner-contact.dto.js';
import { PartnersService } from './partners.service.js';

// 거래처 쪽 담당자. 거래처가 이 회사 것인지 먼저 확인하고, 아니면 404
@Injectable()
export class PartnerContactsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly partners: PartnersService,
  ) {}

  async create(companyId: string, partnerId: string, dto: CreatePartnerContactDto): Promise<PartnerContact> {
    await this.partners.findOwn(companyId, partnerId);
    return this.withPrimary(partnerId, dto.isPrimary, (tx) =>
      tx.partnerContact.create({ data: { ...dto, companyId, partnerId } }),
    );
  }

  // 대표 먼저, 그다음 등록 순. 비활성도 포함한다
  async list(companyId: string, partnerId: string): Promise<PartnerContact[]> {
    await this.partners.findOwn(companyId, partnerId);
    return this.prisma.partnerContact.findMany({
      where: { partnerId },
      orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
    });
  }

  // 비활성으로 바꾸면 대표에서도 빠진다. 비활성인 채로 대표가 될 수는 없다
  async update(
    companyId: string,
    partnerId: string,
    id: string,
    dto: UpdatePartnerContactDto,
  ): Promise<PartnerContact> {
    await this.partners.findOwn(companyId, partnerId);
    const current = await this.prisma.partnerContact.findFirst({ where: { id, partnerId } });
    if (!current) throw new NotFoundException('담당자를 찾을 수 없습니다');

    const isActive = dto.isActive ?? current.isActive;
    if (dto.isPrimary && !isActive) throw new BadRequestException('비활성 담당자는 대표로 정할 수 없습니다');
    const data = { ...dto, ...(!isActive && { isPrimary: false }) };
    return this.withPrimary(partnerId, dto.isPrimary, (tx) => tx.partnerContact.update({ where: { id }, data }));
  }

  // 대표로 정할 때는 같은 트랜잭션에서 기존 대표를 먼저 해제한다
  // 동시에 두 명을 대표로 정하면 하나는 uk_partner_contacts_primary에 걸려 409
  private async withPrimary(
    partnerId: string,
    isPrimary: boolean | undefined,
    write: (tx: Prisma.TransactionClient) => Promise<PartnerContact>,
  ): Promise<PartnerContact> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        if (isPrimary) {
          await tx.partnerContact.updateMany({ where: { partnerId, isPrimary: true }, data: { isPrimary: false } });
        }
        return write(tx);
      });
    } catch (e) {
      if (isUniqueViolation(e, 'uk_partner_contacts_primary')) {
        throw new ConflictException('대표 담당자가 동시에 바뀌었습니다. 다시 시도하세요');
      }
      throw e;
    }
  }
}
