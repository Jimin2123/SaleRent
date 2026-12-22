import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';

import type { Prisma } from '../generated/prisma/client.js';
import type { AuthMember } from '../interfaces/auth.interface.js';
import type { InspectionItem, InspectionList } from '../interfaces/inspection.interface.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { todayInKorea } from '../utils/date.util.js';
import { CreateInspectionDto } from './dto/create-inspection.dto.js';
import { ListInspectionsDto } from './dto/list-inspections.dto.js';

// 정기점검 기록. 모든 조회·수정은 companyId로 범위를 좁히고, 다른 회사 것은 404
@Injectable()
export class InspectionsService {
  private static readonly MEMBER_SELECT = { select: { id: true, user: { select: { name: true } } } } as const;
  private static readonly ITEM_SELECT = {
    id: true,
    inspectedOn: true,
    work: true,
    createdAt: true,
    contract: { select: { id: true, contractNo: true, partner: { select: { id: true, name: true } } } },
    actorMember: InspectionsService.MEMBER_SELECT,
  } satisfies Prisma.InspectionSelect;

  constructor(private readonly prisma: PrismaService) {}

  // 점검 주기가 없는 계약도 기록할 수 있다. 재계약하기 전에 점검한 것은 이전 계약에 남긴다
  async create(member: AuthMember, dto: CreateInspectionDto): Promise<InspectionItem> {
    const { companyId, memberId: actorMemberId } = member;
    if (dto.inspectedOn > todayInKorea()) throw new BadRequestException('앞으로의 날짜로는 기록할 수 없습니다');
    const inspectedOn = new Date(dto.inspectedOn);
    const contract = await this.prisma.rentalContract.findFirst({
      where: { id: dto.contractId, companyId },
      select: {
        id: true,
        items: {
          where: {
            dispatchedAt: { lte: inspectedOn },
            OR: [{ returnedAt: null }, { returnedAt: { gte: inspectedOn } }],
          },
          select: { id: true },
          take: 1,
        },
      },
    });
    if (!contract) throw new NotFoundException('계약을 찾을 수 없습니다');
    if (contract.items.length === 0) throw new BadRequestException('그날 이 계약으로 나가 있던 장비가 없습니다');
    return this.prisma.inspection.create({
      data: { work: dto.work, inspectedOn, contractId: contract.id, companyId, actorMemberId },
      select: InspectionsService.ITEM_SELECT,
    });
  }

  // 최근에 점검한 순
  async list(companyId: string, query: ListInspectionsDto): Promise<InspectionList> {
    const where: Prisma.InspectionWhereInput = {
      companyId,
      contractId: query.contractId,
      ...(query.partnerId && { contract: { partnerId: query.partnerId } }),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.inspection.findMany({
        where,
        select: InspectionsService.ITEM_SELECT,
        orderBy: [{ inspectedOn: 'desc' }, { createdAt: 'desc' }, { id: 'asc' }],
        skip: (query.page - 1) * query.size,
        take: query.size,
      }),
      this.prisma.inspection.count({ where }),
    ]);
    return { items, total, page: query.page, size: query.size };
  }

  async remove(companyId: string, id: string): Promise<void> {
    const { count } = await this.prisma.inspection.deleteMany({ where: { id, companyId } });
    if (count === 0) throw new NotFoundException('점검 기록을 찾을 수 없습니다');
  }
}
