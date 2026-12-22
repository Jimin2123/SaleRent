import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';

import type { Prisma } from '../generated/prisma/client.js';
import type { AuthMember } from '../interfaces/auth.interface.js';
import type {
  DueInspectionList,
  InspectionDates,
  InspectionItem,
  InspectionList,
} from '../interfaces/inspection.interface.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { todayInKorea } from '../utils/date.util.js';
import { CreateInspectionDto } from './dto/create-inspection.dto.js';
import { ListDueInspectionsDto } from './dto/list-due-inspections.dto.js';
import { ListInspectionsDto } from './dto/list-inspections.dto.js';

// 정기점검할 곳과 점검 기록. 모든 조회·수정은 companyId로 범위를 좁히고, 다른 회사 것은 404
@Injectable()
export class InspectionsService {
  // 지금 나가 있는 장비
  private static readonly OUT = { dispatchedAt: { not: null }, returnedAt: null };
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

  // 장비가 나가 있고 점검 주기가 있는 계약. 다음 점검일이 빠른 순
  async listDue(companyId: string, query: ListDueInspectionsDto): Promise<DueInspectionList> {
    const contains = { contains: query.q, mode: 'insensitive' as const };
    const contracts = await this.prisma.rentalContract.findMany({
      where: {
        companyId,
        id: query.contractId,
        partnerId: query.partnerId,
        status: 'ACTIVE',
        inspectionMonths: { not: null },
        items: { some: InspectionsService.OUT },
        ...(query.managerMemberId && { partner: { managerMemberId: query.managerMemberId } }),
        ...(query.q && { OR: [{ contractNo: contains }, { partner: { name: contains } }] }),
      },
      select: {
        id: true,
        contractNo: true,
        inspectionMonths: true,
        inspectionDay: true,
        partner: { select: { id: true, name: true, managerMember: InspectionsService.MEMBER_SELECT } },
        _count: { select: { items: { where: InspectionsService.OUT } } },
      },
    });
    const dates = await this.findDates(contracts.map((contract) => contract.id));
    const all = contracts
      .map(({ _count, inspectionMonths, ...contract }) => ({
        ...contract,
        inspectionMonths: inspectionMonths!,
        itemCount: _count.items,
        ...dates.get(contract.id)!,
      }))
      .sort(
        (a, b) =>
          a.nextInspectionOn.getTime() - b.nextInspectionOn.getTime() ||
          a.partner.name.localeCompare(b.partner.name, 'ko') ||
          a.contractNo.localeCompare(b.contractNo),
      );
    const start = (query.page - 1) * query.size;
    return { items: all.slice(start, start + query.size), total: all.length, page: query.page, size: query.size };
  }

  async remove(companyId: string, id: string): Promise<void> {
    const { count } = await this.prisma.inspection.deleteMany({ where: { id, companyId } });
    if (count === 0) throw new NotFoundException('점검 기록을 찾을 수 없습니다');
  }

  // 마지막 점검일(없으면 처음 출고한 날)에서 주기만큼 뒤. 그 달에 없는 날이면 말일
  // 점검할 날을 정했으면 거기서 가장 가까운 그날. 달을 넘겨 며칠 일찍 가거나 늦게 가도 한 달을 건너뛰거나 되풀이하지 않는다
  // 재계약하면 장비가 그대로 있으므로 이전 계약들의 점검과 출고도 함께 본다
  private async findDates(contractIds: string[]): Promise<Map<string, InspectionDates>> {
    const rows = await this.prisma.$queryRaw<(InspectionDates & { id: string })[]>`
      WITH RECURSIVE chain AS (
        SELECT id AS root_id, id, renewed_from_id FROM rental_contracts WHERE id = ANY(${contractIds}::uuid[])
        UNION ALL
        SELECT chain.root_id, c.id, c.renewed_from_id
        FROM chain JOIN rental_contracts c ON c.id = chain.renewed_from_id
      ), dates AS (
        SELECT chain.root_id,
          MAX((SELECT MAX(inspected_on) FROM inspections WHERE contract_id = chain.id)) AS last_on,
          MIN((SELECT MIN(dispatched_at) FROM rental_contract_items WHERE contract_id = chain.id)) AS first_on
        FROM chain GROUP BY chain.root_id
      ), targets AS (
        SELECT c.id, c.inspection_day, d.last_on,
          (COALESCE(d.last_on, d.first_on) + make_interval(months => c.inspection_months))::date AS target
        FROM dates d JOIN rental_contracts c ON c.id = d.root_id
      )
      SELECT t.id, t.last_on AS "lastInspectedOn",
        CASE WHEN t.inspection_day IS NULL THEN t.target ELSE (
          SELECT day FROM (
            SELECT LEAST(month + t.inspection_day - 1, (month + INTERVAL '1 month')::date - 1) AS day
            FROM (
              SELECT (date_trunc('month', t.target::timestamp) + make_interval(months => shift))::date AS month
              FROM generate_series(-1, 1) AS shift
            ) months
          ) days
          ORDER BY ABS(day - t.target), day LIMIT 1
        ) END AS "nextInspectionOn"
      FROM targets t`;
    return new Map(rows.map(({ id, ...dates }) => [id, dates]));
  }
}
