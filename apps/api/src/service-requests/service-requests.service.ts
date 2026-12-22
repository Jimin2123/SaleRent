import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';

import type { Prisma, ServiceRequest } from '../generated/prisma/client.js';
import type { AuthMember } from '../interfaces/auth.interface.js';
import type { ServiceRequestDetail, ServiceRequestList } from '../interfaces/service-request.interface.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { todayInKorea } from '../utils/date.util.js';
import { toDate } from '../utils/prisma.util.js';
import { CreateServiceRequestDto } from './dto/create-service-request.dto.js';
import { CreateServiceVisitDto } from './dto/create-service-visit.dto.js';
import { ListServiceRequestsDto } from './dto/list-service-requests.dto.js';
import { UpdateServiceRequestDto } from './dto/update-service-request.dto.js';

// AS 접수와 방문 기록. 모든 조회·수정은 companyId로 범위를 좁히고, 다른 회사 접수는 404
@Injectable()
export class ServiceRequestsService {
  private static readonly MEMBER_SELECT = { select: { id: true, user: { select: { name: true } } } } as const;
  private static readonly ITEM_SELECT = {
    id: true,
    symptom: true,
    contactName: true,
    contactPhone: true,
    visitDueOn: true,
    status: true,
    createdAt: true,
    closedAt: true,
    partner: { select: { id: true, name: true } },
    assigneeMember: ServiceRequestsService.MEMBER_SELECT,
    rentalItem: {
      select: {
        id: true,
        contractId: true,
        asset: { select: { id: true, assetNo: true, product: { select: { id: true, name: true, spec: true } } } },
        site: { select: { id: true, name: true } },
      },
    },
  } satisfies Prisma.ServiceRequestSelect;
  private static readonly DETAIL_SELECT = {
    ...ServiceRequestsService.ITEM_SELECT,
    actorMember: ServiceRequestsService.MEMBER_SELECT,
    closedByMember: ServiceRequestsService.MEMBER_SELECT,
    visits: {
      select: {
        id: true,
        visitedOn: true,
        work: true,
        createdAt: true,
        actorMember: ServiceRequestsService.MEMBER_SELECT,
      },
      orderBy: [{ visitedOn: 'asc' }, { createdAt: 'asc' }],
    },
  } satisfies Prisma.ServiceRequestSelect;

  constructor(private readonly prisma: PrismaService) {}

  async create(member: AuthMember, dto: CreateServiceRequestDto): Promise<ServiceRequestDetail> {
    const { companyId, memberId: actorMemberId } = member;
    const { visitDueOn, ...data } = dto;
    const partner = await this.prisma.partner.findFirst({
      where: { id: dto.partnerId, companyId },
      select: { id: true },
    });
    if (!partner) throw new NotFoundException('거래처를 찾을 수 없습니다');
    await this.assertRentalItem(partner.id, dto.rentalItemId);
    await this.assertAssignee(companyId, dto.assigneeMemberId);
    const { id } = await this.prisma.serviceRequest.create({
      data: { ...data, visitDueOn: toDate(visitDueOn), companyId, actorMemberId },
      select: { id: true },
    });
    return this.get(companyId, id);
  }

  // 최근에 접수한 순
  async list(companyId: string, query: ListServiceRequestsDto): Promise<ServiceRequestList> {
    const contains = { contains: query.q, mode: 'insensitive' as const };
    const where: Prisma.ServiceRequestWhereInput = {
      companyId,
      status: query.status,
      assigneeMemberId: query.assigneeMemberId,
      partnerId: query.partnerId,
      ...(query.assetId && { rentalItem: { assetId: query.assetId } }),
      ...(query.q && {
        OR: [
          { symptom: contains },
          { partner: { name: contains } },
          { rentalItem: { asset: { OR: [{ assetNo: contains }, { serialNo: contains }] } } },
        ],
      }),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.serviceRequest.findMany({
        where,
        select: ServiceRequestsService.ITEM_SELECT,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (query.page - 1) * query.size,
        take: query.size,
      }),
      this.prisma.serviceRequest.count({ where }),
    ]);
    return { items, total, page: query.page, size: query.size };
  }

  async get(companyId: string, id: string): Promise<ServiceRequestDetail> {
    const request = await this.prisma.serviceRequest.findFirst({
      where: { id, companyId },
      select: ServiceRequestsService.DETAIL_SELECT,
    });
    if (!request) throw new NotFoundException('AS 접수를 찾을 수 없습니다');
    return request;
  }

  async update(companyId: string, id: string, dto: UpdateServiceRequestDto): Promise<ServiceRequestDetail> {
    const { visitDueOn, ...data } = dto;
    await this.prisma.$transaction(async (tx) => {
      const current = await this.lockOpen(tx, companyId, id);
      // 화면은 바꾸지 않은 값도 함께 보낸다. 그사이 반납한 장비나 퇴사한 담당이어도 그대로 둘 수 있다
      if (dto.rentalItemId !== current.rentalItemId) await this.assertRentalItem(current.partnerId, dto.rentalItemId);
      if (dto.assigneeMemberId !== current.assigneeMemberId) await this.assertAssignee(companyId, dto.assigneeMemberId);
      await tx.serviceRequest.update({ where: { id }, data: { ...data, visitDueOn: toDate(visitDueOn) } });
    });
    return this.get(companyId, id);
  }

  async close(member: AuthMember, id: string, status: 'DONE' | 'CANCELED'): Promise<ServiceRequestDetail> {
    const { companyId, memberId: closedByMemberId } = member;
    await this.prisma.$transaction(async (tx) => {
      await this.lockOpen(tx, companyId, id);
      await tx.serviceRequest.update({ where: { id }, data: { status, closedAt: new Date(), closedByMemberId } });
    });
    return this.get(companyId, id);
  }

  async reopen(companyId: string, id: string): Promise<ServiceRequestDetail> {
    await this.prisma.$transaction(async (tx) => {
      const current = await this.lock(tx, companyId, id);
      if (current.status === 'OPEN') throw new ConflictException('아직 끝나지 않은 AS 접수입니다');
      await tx.serviceRequest.update({
        where: { id },
        data: { status: 'OPEN', closedAt: null, closedByMemberId: null },
      });
    });
    return this.get(companyId, id);
  }

  async addVisit(member: AuthMember, id: string, dto: CreateServiceVisitDto): Promise<ServiceRequestDetail> {
    const { companyId, memberId: actorMemberId } = member;
    if (dto.visitedOn > todayInKorea()) throw new BadRequestException('앞으로의 날짜로는 기록할 수 없습니다');
    await this.prisma.$transaction(async (tx) => {
      await this.lockOpen(tx, companyId, id);
      await tx.serviceVisit.create({
        data: { work: dto.work, visitedOn: new Date(dto.visitedOn), requestId: id, companyId, actorMemberId },
      });
    });
    return this.get(companyId, id);
  }

  async removeVisit(companyId: string, id: string, visitId: string): Promise<ServiceRequestDetail> {
    await this.prisma.$transaction(async (tx) => {
      await this.lockOpen(tx, companyId, id);
      const { count } = await tx.serviceVisit.deleteMany({ where: { id: visitId, requestId: id } });
      if (count === 0) throw new NotFoundException('방문 기록을 찾을 수 없습니다');
    });
    return this.get(companyId, id);
  }

  private async lock(tx: Prisma.TransactionClient, companyId: string, id: string): Promise<ServiceRequest> {
    await tx.$queryRaw`
      SELECT id FROM service_requests WHERE id = ${id}::uuid AND company_id = ${companyId}::uuid FOR UPDATE`;
    const request = await tx.serviceRequest.findFirst({ where: { id, companyId } });
    if (!request) throw new NotFoundException('AS 접수를 찾을 수 없습니다');
    return request;
  }

  private async lockOpen(tx: Prisma.TransactionClient, companyId: string, id: string): Promise<ServiceRequest> {
    const request = await this.lock(tx, companyId, id);
    if (request.status !== 'OPEN') throw new ConflictException('이미 끝난 AS 접수입니다. 고치려면 다시 여세요');
    return request;
  }

  // 그 거래처에 지금 나가 있는 장비만
  private async assertRentalItem(partnerId: string, id: string | null | undefined) {
    if (!id) return;
    const item = await this.prisma.rentalContractItem.findFirst({
      where: { id, partnerId, dispatchedAt: { not: null }, returnedAt: null },
      select: { id: true },
    });
    if (!item) throw new BadRequestException('이 거래처에 나가 있는 장비만 고를 수 있습니다');
  }

  // 담당 직원은 이 회사에 재직 중인 사람만
  private async assertAssignee(companyId: string, id: string | null | undefined) {
    if (!id) return;
    const member = await this.prisma.companyMember.findFirst({
      where: { id, companyId, status: 'ACTIVE' },
      select: { id: true },
    });
    if (!member) throw new BadRequestException('재직 중인 직원만 담당으로 정할 수 있습니다');
  }
}
