import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';

import type { Partner, Prisma, RentalContract, RentalContractItem } from '../generated/prisma/client.js';
import type { AllowanceMethod } from '../generated/prisma/enums.js';
import type { RentalContractDetail, RentalContractList } from '../interfaces/rental-contract.interface.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { toDate } from '../utils/prisma.util.js';
import { currentMonth, feeAt, monthStart, toFee } from '../utils/rental-fee.util.js';
import { CreateRentalContractDto } from './dto/create-rental-contract.dto.js';
import { ListRentalContractsDto } from './dto/list-rental-contracts.dto.js';
import { RentalContractItemDto } from './dto/rental-contract-item.dto.js';
import { UpdateRentalContractDto } from './dto/update-rental-contract.dto.js';

// 렌탈 계약. 모든 조회·수정은 companyId로 범위를 좁히고, 다른 회사 계약은 404
// 작성 중인 계약은 자산 상태를 바꾸지 않는다 (출고할 때 바뀐다)
@Injectable()
export class RentalContractsService {
  // 계약번호: RC-000001부터 회사마다 하나씩 올린다
  private static readonly NO_PREFIX = 'RC-';
  private static readonly NO_DIGITS = 6;

  private static readonly PARTNER_SELECT = { select: { id: true, name: true } };

  // 계약에서 쓰고 있는 장비 줄. 고장으로 회수해 대신할 장비를 기다리는 줄도 들어간다
  static readonly OPEN_ITEM = { terminatedAt: null, replacedBy: null } satisfies Prisma.RentalContractItemWhereInput;

  // 마지막 검침 한 건
  static readonly LAST_READING = {
    select: { readOn: true, mono: true, color: true },
    orderBy: { month: 'desc' },
    take: 1,
  } satisfies Prisma.RentalContractItem$readingsArgs;

  private static readonly LINK_SELECT = { select: { id: true, contractNo: true } };

  private static readonly DETAIL_INCLUDE = {
    partner: RentalContractsService.PARTNER_SELECT,
    renewedFrom: RentalContractsService.LINK_SELECT,
    renewals: { where: { status: { not: 'CANCELED' } }, ...RentalContractsService.LINK_SELECT },
    items: {
      include: {
        asset: {
          select: {
            id: true,
            assetNo: true,
            serialNo: true,
            status: true,
            product: { select: { id: true, name: true, spec: true } },
          },
        },
        site: { select: { id: true, name: true } },
        feeChanges: { orderBy: { effectiveMonth: 'asc' } },
        readings: RentalContractsService.LAST_READING,
      },
      // 교체한 장비는 앞 장비 바로 다음에 보인다
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    },
  } satisfies Prisma.RentalContractInclude;

  constructor(private readonly prisma: PrismaService) {}

  async create(companyId: string, dto: CreateRentalContractDto): Promise<RentalContractDetail> {
    const { items, startDate, endDate, ...rest } = dto;
    this.assertPeriod(startDate, endDate);
    this.assertSameUnitFee(dto.allowanceMethod, items);
    const id = await this.prisma.$transaction(async (tx) => {
      const partner = await this.findPartner(tx, companyId, dto.partnerId);
      if (dto.renewedFromId) await this.assertRenewable(tx, companyId, partner.id, dto.renewedFromId);
      await this.assertItems(tx, companyId, partner.id, items);
      const company = await tx.company.findUniqueOrThrow({
        where: { id: companyId },
        select: { prorationMethod: true, inspectionMonths: true },
      });
      const inspectionMonths = dto.inspectionMonths === undefined ? company.inspectionMonths : dto.inspectionMonths;
      const contract = await tx.rentalContract.create({
        data: {
          ...rest,
          paymentMethod: dto.paymentMethod === undefined ? partner.defaultPaymentMethod : dto.paymentMethod,
          paymentDay: dto.paymentDay === undefined ? partner.defaultPaymentDay : dto.paymentDay,
          prorationMethod: dto.prorationMethod ?? company.prorationMethod,
          inspectionMonths,
          inspectionDay: inspectionMonths === null ? null : dto.inspectionDay,
          startDate: new Date(startDate),
          endDate: new Date(endDate),
          contractNo: await this.nextContractNo(tx, companyId),
          companyId,
        },
      });
      await this.createItems(tx, contract, items);
      return contract.id;
    });
    return this.get(companyId, id);
  }

  // 최근에 만든 계약부터. 장비 수와 이번 달 임대료 합계에서 반납하거나 해지한 장비는 뺀다
  async list(companyId: string, query: ListRentalContractsDto): Promise<RentalContractList> {
    const contains = { contains: query.q, mode: 'insensitive' as const };
    const where: Prisma.RentalContractWhereInput = {
      companyId,
      status: query.status,
      partnerId: query.partnerId,
      ...(query.assetId && { items: { some: { assetId: query.assetId } } }),
      ...(query.q && {
        OR: [
          { contractNo: contains },
          { partner: { name: contains } },
          { items: { some: { asset: { OR: [{ assetNo: contains }, { serialNo: contains }] } } } },
        ],
      }),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.rentalContract.findMany({
        where,
        include: {
          partner: RentalContractsService.PARTNER_SELECT,
          items: { where: { returnedAt: null, terminatedAt: null }, include: { feeChanges: true } },
        },
        orderBy: { contractNo: 'desc' },
        skip: (query.page - 1) * query.size,
        take: query.size,
      }),
      this.prisma.rentalContract.count({ where }),
    ]);
    const month = monthStart(currentMonth());
    const items = rows.map(({ items: lines, ...contract }) => ({
      ...contract,
      itemCount: lines.length,
      monthlyFeeTotal: lines.reduce((sum, line) => sum + feeAt(line, month).monthlyFee, 0),
    }));
    return { items, total, page: query.page, size: query.size };
  }

  async get(companyId: string, id: string): Promise<RentalContractDetail> {
    const contract = await this.prisma.rentalContract.findFirst({
      where: { id, companyId },
      include: RentalContractsService.DETAIL_INCLUDE,
    });
    if (!contract) throw new NotFoundException('계약을 찾을 수 없습니다');
    const { renewals, items, ...rest } = contract;
    const renewedTo = renewals[0] ?? null;
    // 재계약으로 이어진 앞뒤 계약에서 나간 적이 있는 장비
    const linked = await this.prisma.rentalContractItem.findMany({
      where: {
        contractId: { in: [contract.renewedFromId, renewedTo?.id].filter((x) => x != null) },
        dispatchedAt: { not: null },
      },
      include: { readings: RentalContractsService.LAST_READING },
    });
    const previousLines = linked.filter((line) => line.contractId === contract.renewedFromId);
    const nextLines = linked.filter((line) => line.contractId === renewedTo?.id);
    // 넘길 때 앞 줄의 해지일과 뒷줄의 출고일을 같은 날로 적는다
    const isCarried = (old: RentalContractItem, next: RentalContractItem) =>
      old.assetId === next.assetId &&
      old.terminatedAt !== null &&
      old.terminatedAt.getTime() === next.dispatchedAt?.getTime();
    const month = monthStart(currentMonth());
    return {
      ...rest,
      renewedTo,
      items: items.map(({ feeChanges, readings, ...item }) => {
        const previous = item.dispatchedAt
          ? undefined
          : previousLines.find((line) => line.assetId === item.assetId && !line.returnedAt);
        return {
          ...item,
          ...feeAt({ ...item, feeChanges }, month),
          fees: [
            { effectiveMonth: null, ...toFee(item) },
            ...feeChanges.map((change) => ({ effectiveMonth: change.effectiveMonth, ...toFee(change) })),
          ],
          lastReading: readings[0] ?? null,
          carryOver: previous
            ? {
                dispatchedAt: previous.dispatchedAt,
                monoStart: previous.monoStart,
                colorStart: previous.colorStart,
                lastReading: previous.readings[0] ?? null,
              }
            : null,
          carriedIn: previousLines.some((line) => isCarried(line, item)),
          carriedOut: nextLines.some((line) => isCarried(item, line)),
        };
      }),
    };
  }

  // 거래처를 바꾸면 설치 장소가 달라지므로 장비 목록도 함께 받아야 한다
  async update(companyId: string, id: string, dto: UpdateRentalContractDto): Promise<RentalContractDetail> {
    const { items, startDate, endDate, ...rest } = dto;
    await this.prisma.$transaction(async (tx) => {
      const current = await this.lockDraft(tx, companyId, id);
      this.assertPeriod(
        startDate ?? current.startDate.toISOString().slice(0, 10),
        endDate ?? current.endDate.toISOString().slice(0, 10),
      );
      const partnerId = dto.partnerId ?? current.partnerId;
      if (partnerId !== current.partnerId) {
        if (current.renewedFromId) throw new BadRequestException('재계약은 거래처를 바꿀 수 없습니다');
        if (!items) throw new BadRequestException('거래처를 바꾸려면 장비 목록도 함께 보내야 합니다');
        await this.findPartner(tx, companyId, partnerId);
      }
      if (items) {
        await this.assertItems(tx, companyId, partnerId, items);
        await tx.rentalContractItem.deleteMany({ where: { contractId: id } });
      }
      const inspectionMonths = dto.inspectionMonths === undefined ? current.inspectionMonths : dto.inspectionMonths;
      const contract = await tx.rentalContract.update({
        where: { id },
        data: {
          ...rest,
          inspectionDay: inspectionMonths === null ? null : dto.inspectionDay,
          startDate: toDate(startDate) ?? undefined,
          endDate: toDate(endDate) ?? undefined,
        },
      });
      if (items) await this.createItems(tx, contract, items);
      await this.assertPooledFees(tx, contract);
    });
    return this.get(companyId, id);
  }

  async cancel(companyId: string, id: string): Promise<RentalContractDetail> {
    await this.prisma.$transaction(async (tx) => {
      await this.lockDraft(tx, companyId, id);
      await tx.rentalContract.update({ where: { id }, data: { status: 'CANCELED' } });
    });
    return this.get(companyId, id);
  }

  // 계약 행을 잠그고 읽는다. 다른 회사 계약이면 404. 출고·반납도 이걸로 회사 범위를 좁힌다
  async lockOwn(tx: Prisma.TransactionClient, companyId: string, id: string): Promise<RentalContract> {
    await tx.$queryRaw`
      SELECT id FROM rental_contracts WHERE id = ${id}::uuid AND company_id = ${companyId}::uuid FOR UPDATE`;
    const contract = await tx.rentalContract.findFirst({ where: { id, companyId } });
    if (!contract) throw new NotFoundException('계약을 찾을 수 없습니다');
    return contract;
  }

  // 계약 행을 잠그고 진행 중인지 확인한다
  async lockActive(tx: Prisma.TransactionClient, companyId: string, id: string): Promise<RentalContract> {
    const contract = await this.lockOwn(tx, companyId, id);
    if (contract.status !== 'ACTIVE') throw new BadRequestException('진행 중인 계약만 바꿀 수 있습니다');
    return contract;
  }

  assertFeePairs(
    items: Pick<RentalContractItemDto, 'monoIncluded' | 'monoUnitFee' | 'colorIncluded' | 'colorUnitFee'>[],
  ) {
    for (const item of items) {
      if (
        (item.monoIncluded == null) !== (item.monoUnitFee == null) ||
        (item.colorIncluded == null) !== (item.colorUnitFee == null)
      ) {
        throw new BadRequestException('기본 매수와 초과 단가는 함께 넣어야 합니다');
      }
    }
  }

  // 합산 계약이면 이번 달과 앞으로 요금이 바뀌는 달마다 초과 단가가 같은지 확인한다
  async assertPooledFees(tx: Prisma.TransactionClient, contract: RentalContract) {
    if (contract.allowanceMethod !== 'POOLED') return;
    const items = await tx.rentalContractItem.findMany({
      where: { contractId: contract.id, ...RentalContractsService.OPEN_ITEM },
      include: { feeChanges: true },
    });
    const thisMonth = monthStart(currentMonth());
    const changes = items.flatMap((item) => item.feeChanges.map((change) => change.effectiveMonth));
    for (const month of [thisMonth, ...changes.filter((change) => change > thisMonth)]) {
      this.assertSameUnitFee(
        contract.allowanceMethod,
        items.map((item) => feeAt(item, month)),
      );
    }
  }

  // 이 회사의 렌탈할 수 있는 자산인지 확인한다. 임대중·점검중 장비도 미리 담을 수 있다
  // 나갈 수 있는 상태인지는 출고할 때 확인한다
  async assertAssets(tx: Prisma.TransactionClient, companyId: string, assetIds: string[]) {
    const assets = await tx.asset.findMany({
      where: { id: { in: assetIds }, companyId },
      select: { status: true, product: { select: { isRentable: true } } },
    });
    if (assets.length !== assetIds.length) throw new NotFoundException('자산을 찾을 수 없습니다');
    if (assets.some((asset) => !asset.product.isRentable)) {
      throw new BadRequestException('렌탈할 수 있는 품목의 장비만 담을 수 있습니다');
    }
    if (assets.some((asset) => asset.status === 'SOLD' || asset.status === 'DISPOSED')) {
      throw new BadRequestException('판매하거나 폐기한 장비는 담을 수 없습니다');
    }
  }

  // 계약 행을 잠그고 작성 중인지 확인한다. 수정과 취소가 겹쳐도 취소한 계약이 바뀌지 않는다
  private async lockDraft(tx: Prisma.TransactionClient, companyId: string, id: string): Promise<RentalContract> {
    const contract = await this.lockOwn(tx, companyId, id);
    if (contract.status !== 'DRAFT') throw new BadRequestException('작성 중인 계약만 고치거나 취소할 수 있습니다');
    return contract;
  }

  private async findPartner(tx: Prisma.TransactionClient, companyId: string, partnerId: string): Promise<Partner> {
    const partner = await tx.partner.findFirst({ where: { id: partnerId, companyId } });
    if (!partner) throw new NotFoundException('거래처를 찾을 수 없습니다');
    if (!partner.isCustomer || partner.status !== 'ACTIVE') {
      throw new BadRequestException('거래중인 매출 거래처만 계약할 수 있습니다');
    }
    return partner;
  }

  // 재계약할 수 있는 이전 계약인지 확인한다. 행을 잠가 동시에 두 번 재계약하지 못하게 한다
  private async assertRenewable(tx: Prisma.TransactionClient, companyId: string, partnerId: string, id: string) {
    const previous = await this.lockOwn(tx, companyId, id);
    if (previous.status !== 'ACTIVE' && previous.status !== 'ENDED') {
      throw new BadRequestException('진행 중이거나 종료한 계약만 재계약할 수 있습니다');
    }
    if (previous.partnerId !== partnerId) throw new BadRequestException('재계약은 거래처를 바꿀 수 없습니다');
    const renewals = await tx.rentalContract.count({ where: { renewedFromId: id, status: { not: 'CANCELED' } } });
    if (renewals > 0) throw new BadRequestException('이미 재계약한 계약입니다');
  }

  private async assertItems(
    tx: Prisma.TransactionClient,
    companyId: string,
    partnerId: string,
    items: RentalContractItemDto[],
  ) {
    this.assertFeePairs(items);
    await this.assertAssets(
      tx,
      companyId,
      items.map((item) => item.assetId),
    );

    const siteIds = [...new Set(items.flatMap((item) => item.siteId ?? []))];
    const sites = await tx.partnerSite.count({ where: { id: { in: siteIds }, partnerId, isActive: true } });
    if (sites !== siteIds.length) throw new BadRequestException('이 거래처의 사용 중인 장소만 고를 수 있습니다');
  }

  private async createItems(tx: Prisma.TransactionClient, contract: RentalContract, items: RentalContractItemDto[]) {
    await tx.rentalContractItem.createMany({
      data: items.map((item, sortOrder) => ({
        ...item,
        sortOrder,
        contractId: contract.id,
        companyId: contract.companyId,
        partnerId: contract.partnerId,
      })),
    });
  }

  // 마지막 번호 + 1. 회사 행을 잠가 동시에 등록해도 번호가 겹치지 않는다
  private async nextContractNo(tx: Prisma.TransactionClient, companyId: string): Promise<string> {
    const { NO_PREFIX: prefix, NO_DIGITS: digits } = RentalContractsService;
    await tx.$queryRaw`SELECT id FROM companies WHERE id = ${companyId}::uuid FOR NO KEY UPDATE`;
    const last = await tx.rentalContract.findFirst({
      where: { companyId },
      orderBy: { contractNo: 'desc' },
      select: { contractNo: true },
    });
    const next = Number(last?.contractNo.slice(prefix.length) ?? 0) + 1;
    return `${prefix}${String(next).padStart(digits, '0')}`;
  }

  // 합산하면 초과 매수가 어느 장비 것인지 나눌 수 없어 단가가 하나여야 한다. 카운터가 없는 장비는 빼고 본다
  private assertSameUnitFee(
    method: AllowanceMethod | undefined,
    items: Pick<RentalContractItemDto, 'monoUnitFee' | 'colorUnitFee'>[],
  ) {
    if (method !== 'POOLED') return;
    const monoFees = new Set(items.flatMap((item) => item.monoUnitFee ?? []));
    const colorFees = new Set(items.flatMap((item) => item.colorUnitFee ?? []));
    if (monoFees.size > 1 || colorFees.size > 1) {
      throw new BadRequestException('기본 매수를 합산하는 계약은 장비들의 초과 단가가 같아야 합니다');
    }
  }

  private assertPeriod(startDate: string, endDate: string) {
    if (endDate < startDate) throw new BadRequestException('만기일은 시작일보다 빠를 수 없습니다');
  }
}
