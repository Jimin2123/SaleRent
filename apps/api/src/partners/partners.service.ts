import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';

import type { Partner, Prisma } from '../generated/prisma/client.js';
import type { PartnerStatus } from '../generated/prisma/enums.js';
import type { PartnerDetail, PartnerDuplicate, PartnerList } from '../interfaces/partner.interface.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreatePartnerDto } from './dto/create-partner.dto.js';
import { ListPartnersDto } from './dto/list-partners.dto.js';
import { UpdatePartnerDto } from './dto/update-partner.dto.js';

// 모든 조회·수정은 companyId로 범위를 좁힌다. 다른 회사 거래처는 없는 것처럼 404
@Injectable()
export class PartnersService {
  // 개인 거래처는 사업자 정보를 갖지 않는다 (ck_partners_individual_no_biz)
  private static readonly NO_BIZ_INFO = {
    businessRegistrationNo: null,
    representativeName: null,
    businessType: null,
    businessItem: null,
  };

  private static readonly MANAGER_INCLUDE = {
    managerMember: { select: { id: true, status: true, user: { select: { name: true } } } },
  } satisfies Prisma.PartnerInclude;

  constructor(private readonly prisma: PrismaService) {}

  // 담당자를 함께 받으면 거래처와 한 트랜잭션으로 저장한다
  async create(companyId: string, dto: CreatePartnerDto): Promise<PartnerDetail> {
    const { contacts = [], ...partnerInput } = dto;
    const isSupplier = dto.isSupplier ?? false;
    const isCustomer = dto.isCustomer ?? true;
    this.assertRole(isSupplier, isCustomer);
    if (contacts.filter((c) => c.isPrimary).length > 1) {
      throw new BadRequestException('대표 담당자는 한 명만 정할 수 있습니다');
    }
    await this.assertManager(companyId, dto.managerMemberId);
    const id = await this.prisma.$transaction(async (tx) => {
      const partner = await tx.partner.create({
        data: {
          ...partnerInput,
          ...(dto.partyType === 'INDIVIDUAL' && PartnersService.NO_BIZ_INFO),
          isSupplier,
          isCustomer,
          companyId,
        },
      });
      await tx.partnerContact.createMany({
        data: contacts.map((c) => ({ ...c, companyId, partnerId: partner.id })),
      });
      return partner.id;
    });
    return this.get(companyId, id);
  }

  async list(companyId: string, query: ListPartnersDto): Promise<PartnerList> {
    const where = {
      companyId,
      status: query.status,
      managerMemberId: query.managerMemberId,
      ...(query.role === 'SUPPLIER' && { isSupplier: true }),
      ...(query.role === 'CUSTOMER' && { isCustomer: true }),
      ...(query.q && {
        OR: [
          { name: { contains: query.q, mode: 'insensitive' as const } },
          { businessRegistrationNo: { contains: query.q } },
          { phone: { contains: query.q } },
        ],
      }),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.partner.findMany({
        where,
        include: PartnersService.MANAGER_INCLUDE,
        orderBy: { name: 'asc' },
        skip: (query.page - 1) * query.size,
        take: query.size,
      }),
      this.prisma.partner.count({ where }),
    ]);
    return { items, total, page: query.page, size: query.size };
  }

  // 상세: 담당자(대표 먼저)와 장소를 함께 담는다. 비활성도 포함한다
  async get(companyId: string, id: string): Promise<PartnerDetail> {
    const partner = await this.prisma.partner.findFirst({
      where: { id, companyId },
      include: {
        ...PartnersService.MANAGER_INCLUDE,
        contacts: { orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }] },
        sites: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (!partner) throw new NotFoundException('거래처를 찾을 수 없습니다');
    return partner;
  }

  // 이 회사의 거래처인지 확인한다. 담당자·장소도 이걸로 회사 범위를 좁힌다
  async findOwn(companyId: string, id: string): Promise<Partner> {
    const partner = await this.prisma.partner.findFirst({ where: { id, companyId } });
    if (!partner) throw new NotFoundException('거래처를 찾을 수 없습니다');
    return partner;
  }

  // 사업자에서 개인으로 바꾸면 사업자 정보를 비운다
  async update(companyId: string, id: string, dto: UpdatePartnerDto): Promise<Partner> {
    const current = await this.findOwn(companyId, id);
    this.assertRole(dto.isSupplier ?? current.isSupplier, dto.isCustomer ?? current.isCustomer);
    await this.assertManager(companyId, dto.managerMemberId);
    const partyType = dto.partyType ?? current.partyType;
    return this.prisma.partner.update({
      where: { id },
      data: { ...dto, ...(partyType === 'INDIVIDUAL' && PartnersService.NO_BIZ_INFO) },
    });
  }

  async updateStatus(companyId: string, id: string, status: PartnerStatus): Promise<Partner> {
    await this.findOwn(companyId, id);
    return this.prisma.partner.update({ where: { id }, data: { status } });
  }

  findDuplicates(companyId: string, businessRegistrationNo: string): Promise<PartnerDuplicate[]> {
    return this.prisma.partner.findMany({
      where: { companyId, businessRegistrationNo },
      select: { id: true, name: true, status: true },
      orderBy: { name: 'asc' },
    });
  }

  // 담당 직원은 이 회사에 재직 중인 사람만. 비우는 것(null)은 언제나 된다
  private async assertManager(companyId: string, managerMemberId: string | null | undefined) {
    if (!managerMemberId) return;
    const member = await this.prisma.companyMember.findFirst({
      where: { id: managerMemberId, companyId, status: 'ACTIVE' },
      select: { id: true },
    });
    if (!member) throw new BadRequestException('재직 중인 직원만 담당으로 정할 수 있습니다');
  }

  // 매입·매출 중 하나 이상 (ck_partners_role). DB 오류 전에 400으로 알려 준다
  private assertRole(isSupplier: boolean, isCustomer: boolean) {
    if (!isSupplier && !isCustomer) {
      throw new BadRequestException('매입거래처와 매출거래처 중 하나 이상 선택해야 합니다');
    }
  }
}
