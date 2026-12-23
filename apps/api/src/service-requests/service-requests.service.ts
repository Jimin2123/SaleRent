import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';

import type { Prisma, ServiceRequest } from '../generated/prisma/client.js';
import type { AuthMember } from '../interfaces/auth.interface.js';
import type {
  RentedItem,
  RepairRecord,
  ServiceRequestDetail,
  ServiceRequestList,
} from '../interfaces/service-request.interface.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RentalContractsService } from '../rental-contracts/rental-contracts.service.js';
import { RentalDispatchService } from '../rental-contracts/rental-dispatch.service.js';
import { StocksService } from '../stocks/stocks.service.js';
import { todayInKorea } from '../utils/date.util.js';
import { toDate } from '../utils/prisma.util.js';
import { documentDueDate } from '../utils/rental-invoice.util.js';
import { calculateSaleAmounts, MAX_AMOUNT } from '../utils/sale.util.js';
import { CreateServiceRequestDto } from './dto/create-service-request.dto.js';
import { CreateServiceVisitDto } from './dto/create-service-visit.dto.js';
import { ListServiceRequestsDto } from './dto/list-service-requests.dto.js';
import { ReplaceServiceItemDto } from './dto/replace-service-item.dto.js';
import { ReturnServiceItemDto } from './dto/return-service-item.dto.js';
import { ServicePartDto } from './dto/service-part.dto.js';
import { UpdateServiceChargeDto } from './dto/update-service-charge.dto.js';
import { UpdateServiceRequestDto } from './dto/update-service-request.dto.js';

// AS 접수와 방문 기록. 모든 조회·수정은 companyId로 범위를 좁히고, 다른 회사 접수는 404
@Injectable()
export class ServiceRequestsService {
  // 거래처에 지금 나가 있는 장비
  private static readonly OUT = { dispatchedAt: { not: null }, returnedAt: null };
  private static readonly MEMBER_SELECT = { select: { id: true, user: { select: { name: true } } } } as const;
  private static readonly ASSET_SELECT = {
    select: { id: true, assetNo: true, product: { select: { id: true, name: true, spec: true } } },
  } as const;
  // 나가고 돌아온 날과 그때의 카운터
  private static readonly MOVE_SELECT = {
    dispatchedAt: true,
    monoStart: true,
    colorStart: true,
    returnedAt: true,
    monoEnd: true,
    colorEnd: true,
  } as const;
  private static readonly ITEM_SELECT = {
    id: true,
    symptom: true,
    contactName: true,
    contactPhone: true,
    visitDueOn: true,
    status: true,
    createdAt: true,
    startedAt: true,
    closedAt: true,
    partner: { select: { id: true, name: true } },
    assigneeMember: ServiceRequestsService.MEMBER_SELECT,
    rentalItem: {
      select: {
        id: true,
        contractId: true,
        asset: ServiceRequestsService.ASSET_SELECT,
        site: { select: { id: true, name: true } },
      },
    },
  } satisfies Prisma.ServiceRequestSelect;
  private static readonly DETAIL_SELECT = {
    ...ServiceRequestsService.ITEM_SELECT,
    laborFee: true,
    hasVat: true,
    vatIncluded: true,
    supplyAmount: true,
    vatAmount: true,
    totalAmount: true,
    dueDate: true,
    allocations: { select: { amount: true } },
    actorMember: ServiceRequestsService.MEMBER_SELECT,
    closedByMember: ServiceRequestsService.MEMBER_SELECT,
    inspection: { select: { id: true, inspectedOn: true, contractId: true } },
    rentalItem: {
      select: {
        ...ServiceRequestsService.ITEM_SELECT.rentalItem.select,
        ...ServiceRequestsService.MOVE_SELECT,
        monoIncluded: true,
        colorIncluded: true,
        terminatedAt: true,
        readings: RentalContractsService.LAST_READING,
        replacedBy: {
          select: { id: true, asset: ServiceRequestsService.ASSET_SELECT, ...ServiceRequestsService.MOVE_SELECT },
        },
      },
    },
    visits: {
      select: {
        id: true,
        visitedOn: true,
        work: true,
        createdAt: true,
        actorMember: ServiceRequestsService.MEMBER_SELECT,
        parts: {
          select: {
            id: true,
            quantity: true,
            unitPrice: true,
            amount: true,
            product: { select: { id: true, name: true, spec: true, unit: true } },
          },
          orderBy: { product: { name: 'asc' } },
        },
      },
      orderBy: [{ visitedOn: 'asc' }, { createdAt: 'asc' }],
    },
  } satisfies Prisma.ServiceRequestSelect;

  constructor(
    private readonly prisma: PrismaService,
    private readonly dispatches: RentalDispatchService,
    private readonly stocks: StocksService,
  ) {}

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
    const vatIncluded = await this.findVatIncluded(this.prisma, companyId);
    const { id } = await this.prisma.serviceRequest.create({
      data: { ...data, vatIncluded, visitDueOn: toDate(visitDueOn), companyId, actorMemberId },
      select: { id: true },
    });
    return this.get(companyId, id);
  }

  // 정기점검하면서 고친 것을 완료한 AS로 남긴다. 금액은 0원이고, 받을 돈이 있으면 다시 열어 적는다
  async recordRepair(tx: Prisma.TransactionClient, member: AuthMember, repair: RepairRecord): Promise<string> {
    const { companyId, memberId: actorMemberId } = member;
    const { partnerId, rentalItemId, symptom, visitedOn, work, parts } = repair;
    const now = new Date();
    const request = await tx.serviceRequest.create({
      data: {
        partnerId,
        rentalItemId,
        symptom,
        status: 'DONE',
        startedAt: now,
        closedAt: now,
        vatIncluded: await this.findVatIncluded(tx, companyId),
        companyId,
        actorMemberId,
        closedByMemberId: actorMemberId,
      },
    });
    const visit = await tx.serviceVisit.create({
      data: { work, visitedOn, requestId: request.id, companyId, actorMemberId },
    });
    await this.useParts(tx, member, visit.id, request, parts);
    return request.id;
  }

  // 최근에 접수한 순. 끝나지 않은 접수만 볼 때는 날짜를 안 정한 것부터, 그다음은 방문 예정일이 빠른 순
  async list(companyId: string, query: ListServiceRequestsDto): Promise<ServiceRequestList> {
    const contains = { contains: query.q, mode: 'insensitive' as const };
    const isUnfinished = query.status && ['UNFINISHED', 'OPEN', 'IN_PROGRESS'].includes(query.status);
    const where: Prisma.ServiceRequestWhereInput = {
      companyId,
      status: query.status === 'UNFINISHED' ? { in: ['OPEN', 'IN_PROGRESS'] } : query.status,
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
        orderBy: [
          ...(isUnfinished ? [{ visitDueOn: { sort: 'asc', nulls: 'first' } } as const] : []),
          { createdAt: 'desc' },
          { id: 'asc' },
        ],
        skip: (query.page - 1) * query.size,
        take: query.size,
      }),
      this.prisma.serviceRequest.count({ where }),
    ]);
    return { items, total, page: query.page, size: query.size };
  }

  // 그 거래처에 지금 나가 있는 장비. 관리번호 순
  async rentedItems(companyId: string, partnerId: string): Promise<RentedItem[]> {
    return this.prisma.rentalContractItem.findMany({
      where: { companyId, partnerId, ...ServiceRequestsService.OUT },
      select: {
        id: true,
        contractId: true,
        asset: { select: { ...ServiceRequestsService.ASSET_SELECT.select, serialNo: true } },
        site: { select: { id: true, name: true } },
      },
      orderBy: { asset: { assetNo: 'asc' } },
    });
  }

  async get(companyId: string, id: string): Promise<ServiceRequestDetail> {
    const found = await this.prisma.serviceRequest.findFirst({
      where: { id, companyId },
      select: ServiceRequestsService.DETAIL_SELECT,
    });
    if (!found) throw new NotFoundException('AS 접수를 찾을 수 없습니다');
    const { allocations, ...rest } = found;
    const request = { ...rest, paidAmount: allocations.reduce((sum, allocation) => sum + allocation.amount, 0) };
    if (!request.rentalItem) return { ...request, rentalItem: null };
    const { readings, ...rentalItem } = request.rentalItem;
    return { ...request, rentalItem: { ...rentalItem, lastReading: readings[0] ?? null } };
  }

  async update(companyId: string, id: string, dto: UpdateServiceRequestDto): Promise<ServiceRequestDetail> {
    const { visitDueOn, ...data } = dto;
    await this.prisma.$transaction(async (tx) => {
      const current = await this.lockUnfinished(tx, companyId, id);
      // 화면은 바꾸지 않은 값도 함께 보낸다. 그사이 반납한 장비나 퇴사한 담당이어도 그대로 둘 수 있다
      if (dto.rentalItemId !== current.rentalItemId) await this.assertRentalItem(current.partnerId, dto.rentalItemId);
      if (dto.assigneeMemberId !== current.assigneeMemberId) await this.assertAssignee(companyId, dto.assigneeMemberId);
      await tx.serviceRequest.update({ where: { id }, data: { ...data, visitDueOn: toDate(visitDueOn) } });
    });
    return this.get(companyId, id);
  }

  // 수리비와 부가세, 이미 적은 소모품의 단가를 고치고 합계를 다시 계산한다
  async updateCharge(companyId: string, id: string, dto: UpdateServiceChargeDto): Promise<ServiceRequestDetail> {
    const { parts, ...charge } = dto;
    await this.prisma.$transaction(async (tx) => {
      const request = await this.lockUnfinished(tx, companyId, id);
      const rows = await tx.serviceVisitPart.findMany({
        where: { id: { in: parts.map((part) => part.id) }, visit: { requestId: id } },
      });
      const quantities = new Map(rows.map((row) => [row.id, row.quantity]));
      for (const { id: partId, unitPrice } of parts) {
        const quantity = quantities.get(partId);
        if (!quantity) throw new NotFoundException('쓴 소모품을 찾을 수 없습니다');
        await tx.serviceVisitPart.update({
          where: { id: partId },
          data: { unitPrice, amount: this.partAmount(quantity, unitPrice) },
        });
      }
      await this.recalculate(tx, { ...request, ...charge });
    });
    return this.get(companyId, id);
  }

  async start(companyId: string, id: string): Promise<ServiceRequestDetail> {
    await this.prisma.$transaction(async (tx) => {
      const request = await this.lockUnfinished(tx, companyId, id);
      if (request.startedAt) throw new ConflictException('이미 진행 중인 AS입니다');
      await this.markStarted(tx, request);
    });
    return this.get(companyId, id);
  }

  async close(member: AuthMember, id: string, status: 'DONE' | 'CANCELED'): Promise<ServiceRequestDetail> {
    const { companyId, memberId: closedByMemberId } = member;
    await this.prisma.$transaction(async (tx) => {
      const { partnerId, totalAmount } = await this.lockUnfinished(tx, companyId, id);
      const dueDate = status === 'DONE' && totalAmount > 0 ? await this.findDueDate(tx, companyId, partnerId) : null;
      await tx.serviceRequest.update({
        where: { id },
        data: { status, dueDate, closedAt: new Date(), closedByMemberId },
      });
    });
    return this.get(companyId, id);
  }

  // 시작했던 접수는 진행 중으로, 아니면 접수로 돌아간다
  async reopen(companyId: string, id: string): Promise<ServiceRequestDetail> {
    await this.prisma.$transaction(async (tx) => {
      const current = await this.lock(tx, companyId, id);
      if (!current.closedAt) throw new ConflictException('아직 끝나지 않은 AS 접수입니다');
      const paid = await tx.paymentAllocation.findFirst({ where: { serviceRequestId: id }, select: { id: true } });
      if (paid) throw new ConflictException('입금이 기록된 AS입니다. 입금을 먼저 취소하세요');
      await tx.serviceRequest.update({
        where: { id },
        data: {
          status: current.startedAt ? 'IN_PROGRESS' : 'OPEN',
          dueDate: null,
          closedAt: null,
          closedByMemberId: null,
        },
      });
    });
    return this.get(companyId, id);
  }

  async addVisit(member: AuthMember, id: string, dto: CreateServiceVisitDto): Promise<ServiceRequestDetail> {
    const { companyId, memberId: actorMemberId } = member;
    if (dto.visitedOn > todayInKorea()) throw new BadRequestException('앞으로의 날짜로는 기록할 수 없습니다');
    await this.prisma.$transaction(async (tx) => {
      const request = await this.lockUnfinished(tx, companyId, id);
      await this.markStarted(tx, request);
      const visit = await tx.serviceVisit.create({
        data: { work: dto.work, visitedOn: new Date(dto.visitedOn), requestId: id, companyId, actorMemberId },
      });
      if (dto.parts?.length) {
        await this.useParts(tx, member, visit.id, request, dto.parts);
        await this.recalculate(tx, request);
      }
    });
    return this.get(companyId, id);
  }

  // 그 방문에서 쓴 소모품은 재고로 되돌린다
  async removeVisit(member: AuthMember, id: string, visitId: string): Promise<ServiceRequestDetail> {
    const { companyId } = member;
    await this.prisma.$transaction(async (tx) => {
      const request = await this.lockUnfinished(tx, companyId, id);
      await tx.serviceVisitPart.deleteMany({ where: { visitId, visit: { requestId: id } } });
      const { count } = await tx.serviceVisit.deleteMany({ where: { id: visitId, requestId: id } });
      if (count === 0) throw new NotFoundException('방문 기록을 찾을 수 없습니다');
      await this.stocks.restore(tx, member, { sourceType: 'SERVICE_VISIT', sourceId: visitId });
      await this.recalculate(tx, request);
    });
    return this.get(companyId, id);
  }

  async return(member: AuthMember, id: string, dto: ReturnServiceItemDto): Promise<ServiceRequestDetail> {
    const { date, ...counters } = dto;
    await this.prisma.$transaction(async (tx) => {
      const { itemId, contractId, symptom } = await this.lockWithItem(tx, member.companyId, id);
      const items = [{ itemId, ...counters }];
      await this.dispatches.returnItems(tx, member, contractId, { date, items }, `AS 회수: ${symptom}`);
    });
    return this.get(member.companyId, id);
  }

  async replace(member: AuthMember, id: string, dto: ReplaceServiceItemDto): Promise<ServiceRequestDetail> {
    await this.prisma.$transaction(async (tx) => {
      const { itemId, contractId, symptom } = await this.lockWithItem(tx, member.companyId, id);
      await this.dispatches.replaceItem(tx, member, contractId, itemId, { ...dto, reason: symptom });
    });
    return this.get(member.companyId, id);
  }

  // 방문하거나 장비를 회수·교체하면 진행 중이 된다. 이미 시작했으면 그대로 둔다
  private async markStarted(tx: Prisma.TransactionClient, { id, startedAt }: ServiceRequest) {
    if (startedAt) return;
    await tx.serviceRequest.update({ where: { id }, data: { status: 'IN_PROGRESS', startedAt: new Date() } });
  }

  // 끝나지 않은 접수를 잠그고 진행 중으로 바꾼 뒤 고장 난 장비의 계약 줄을 찾는다. 증상은 자산 이력의 사유 칸에 들어가게 줄인다
  private async lockWithItem(tx: Prisma.TransactionClient, companyId: string, id: string) {
    const request = await this.lockUnfinished(tx, companyId, id);
    if (!request.rentalItemId) {
      throw new BadRequestException('임대 장비를 고른 AS 접수만 회수하거나 교체할 수 있습니다');
    }
    await this.markStarted(tx, request);
    const { contractId } = await tx.rentalContractItem.findUniqueOrThrow({
      where: { id: request.rentalItemId },
      select: { contractId: true },
    });
    return { itemId: request.rentalItemId, contractId, symptom: request.symptom.slice(0, 200) };
  }

  // 받을 돈을 수리비와 쓴 소모품으로 다시 계산한다. 접수를 잠근 뒤에 부른다
  private async recalculate(tx: Prisma.TransactionClient, { id, laborFee, hasVat, vatIncluded }: ServiceRequest) {
    const { _sum } = await tx.serviceVisitPart.aggregate({
      where: { visit: { requestId: id } },
      _sum: { amount: true },
    });
    const total = laborFee + (_sum.amount ?? 0);
    const amounts = hasVat
      ? calculateSaleAmounts(total, vatIncluded)
      : { supplyAmount: total, vatAmount: 0, totalAmount: total };
    this.assertAmount(amounts.totalAmount);
    await tx.serviceRequest.update({ where: { id }, data: { laborFee, hasVat, ...amounts } });
  }

  private partAmount(quantity: number, unitPrice: number): number {
    const amount = quantity * unitPrice;
    this.assertAmount(amount);
    return amount;
  }

  private assertAmount(amount: number) {
    if (amount > MAX_AMOUNT) throw new BadRequestException('AS 청구금액이 너무 큽니다');
  }

  // 회사가 금액을 부가세 포함으로 적는지. 판매와 같은 설정을 쓴다
  private async findVatIncluded(client: Prisma.TransactionClient, companyId: string): Promise<boolean> {
    const { saleVatIncluded } = await client.company.findUniqueOrThrow({
      where: { id: companyId },
      select: { saleVatIncluded: true },
    });
    return saleVatIncluded;
  }

  // 오늘 완료한 AS의 결제 기한. 판매와 같은 규칙
  private async findDueDate(tx: Prisma.TransactionClient, companyId: string, partnerId: string): Promise<Date> {
    const { defaultPaymentDay, company } = await tx.partner.findUniqueOrThrow({
      where: { id: partnerId, companyId },
      select: { defaultPaymentDay: true, company: { select: { paymentDueMonth: true } } },
    });
    return documentDueDate(todayInKorea(), defaultPaymentDay, company.paymentDueMonth);
  }

  // 쓴 소모품을 단가와 함께 남기고 재고에서 뺀다
  private async useParts(
    tx: Prisma.TransactionClient,
    member: AuthMember,
    visitId: string,
    { partnerId, rentalItemId }: ServiceRequest,
    parts: ServicePartDto[],
  ) {
    const partOf = new Map(parts.map((part) => [part.productId, part]));
    const partner = await tx.partner.findUniqueOrThrow({ where: { id: partnerId }, select: { name: true } });
    const source = { sourceType: 'SERVICE_VISIT', sourceId: visitId, memo: `AS ${partner.name}` } as const;
    for (const { id: productId, defaultSalePrice } of await this.stocks.use(tx, member, parts, source)) {
      const { quantity, unitPrice = rentalItemId ? 0 : (defaultSalePrice ?? 0) } = partOf.get(productId)!;
      const amount = this.partAmount(quantity, unitPrice);
      await tx.serviceVisitPart.create({
        data: { quantity, unitPrice, amount, productId, visitId, companyId: member.companyId },
      });
    }
  }

  private async lock(tx: Prisma.TransactionClient, companyId: string, id: string): Promise<ServiceRequest> {
    await tx.$queryRaw`
      SELECT id FROM service_requests WHERE id = ${id}::uuid AND company_id = ${companyId}::uuid FOR UPDATE`;
    const request = await tx.serviceRequest.findFirst({ where: { id, companyId } });
    if (!request) throw new NotFoundException('AS 접수를 찾을 수 없습니다');
    return request;
  }

  private async lockUnfinished(tx: Prisma.TransactionClient, companyId: string, id: string): Promise<ServiceRequest> {
    const request = await this.lock(tx, companyId, id);
    if (request.closedAt) throw new ConflictException('이미 끝난 AS 접수입니다. 고치려면 다시 여세요');
    return request;
  }

  // 그 거래처에 지금 나가 있는 장비만
  private async assertRentalItem(partnerId: string, id: string | null | undefined) {
    if (!id) return;
    const item = await this.prisma.rentalContractItem.findFirst({
      where: { id, partnerId, ...ServiceRequestsService.OUT },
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
