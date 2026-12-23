import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';

import { AssetStatusService } from '../assets/asset-status.service.js';
import type { Partner, Prisma, Sale } from '../generated/prisma/client.js';
import type { AuthMember } from '../interfaces/auth.interface.js';
import type { SaleDetail, SaleLine, SaleList, SellableList, ShippableItem } from '../interfaces/sale.interface.js';
import { PaymentsService } from '../payments/payments.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { StocksService } from '../stocks/stocks.service.js';
import { todayInKorea } from '../utils/date.util.js';
import { nextDocumentNo } from '../utils/document-no.util.js';
import { monthStart, nextMonthStart } from '../utils/rental-fee.util.js';
import { invoiceDueDate } from '../utils/rental-invoice.util.js';
import { calculateSaleAmounts } from '../utils/sale.util.js';
import { CreateSaleDto } from './dto/create-sale.dto.js';
import { ListSalesDto } from './dto/list-sales.dto.js';
import { ListSellablesDto } from './dto/list-sellables.dto.js';
import { SaleItemDto } from './dto/sale-item.dto.js';
import { ShipSaleDto } from './dto/ship-sale.dto.js';

// 판매. 모든 조회·수정은 companyId로 범위를 좁히고, 다른 회사 판매는 404
// 재고와 장비 상태는 출고할 때 바뀐다. 한 줄이라도 출고할 수 없으면 아무것도 바꾸지 않는다
@Injectable()
export class SalesService {
  // 판매번호: SL-000001부터 회사마다 하나씩 올린다
  private static readonly NO_PREFIX = 'SL-';

  // 금액 칸(Int)에 담을 수 있는 가장 큰 값
  private static readonly MAX_AMOUNT = 2_147_483_647;

  private static readonly HEAD_SELECT = {
    id: true,
    saleNo: true,
    status: true,
    soldOn: true,
    shippedOn: true,
    vatIncluded: true,
    supplyAmount: true,
    vatAmount: true,
    totalAmount: true,
    dueDate: true,
    paymentMethod: true,
    memo: true,
    createdAt: true,
    canceledAt: true,
    partner: { select: { id: true, name: true } },
    allocations: { select: { amount: true } },
  } satisfies Prisma.SaleSelect;

  private static readonly ACTOR_SELECT = { select: { id: true, user: { select: { name: true } } } } as const;

  private static readonly DETAIL_SELECT = {
    ...SalesService.HEAD_SELECT,
    actorMember: SalesService.ACTOR_SELECT,
    canceledByMember: SalesService.ACTOR_SELECT,
    items: {
      select: {
        id: true,
        quantity: true,
        unitPrice: true,
        amount: true,
        product: { select: { id: true, name: true, spec: true, unit: true } },
        asset: { select: { id: true, assetNo: true, serialNo: true } },
      },
      orderBy: { sortOrder: 'asc' },
    },
  } satisfies Prisma.SaleSelect;

  constructor(
    private readonly prisma: PrismaService,
    private readonly assetStatus: AssetStatusService,
    private readonly stocks: StocksService,
    private readonly payments: PaymentsService,
  ) {}

  async create(member: AuthMember, dto: CreateSaleDto): Promise<SaleDetail> {
    const { companyId, memberId: actorMemberId } = member;
    if (dto.soldOn > todayInKorea()) throw new BadRequestException('앞으로의 날짜로는 등록할 수 없습니다');
    if (!dto.partnerId && !dto.paymentMethod) {
      throw new BadRequestException('거래처가 없는 판매는 받은 방법을 골라야 합니다');
    }
    const soldOn = new Date(dto.soldOn);
    const id = await this.prisma.$transaction(async (tx) => {
      const partner = dto.partnerId ? await this.findPartner(tx, companyId, dto.partnerId) : null;
      const lines = await this.toLines(tx, companyId, dto.items);
      const { saleNo, saleVatIncluded, paymentDueMonth } = await this.lockCompany(tx, companyId);
      const amounts = calculateSaleAmounts(
        lines.reduce((sum, line) => sum + line.amount, 0),
        saleVatIncluded,
      );
      if (amounts.totalAmount > SalesService.MAX_AMOUNT) throw new BadRequestException('판매 금액이 너무 큽니다');
      // 결제일이 판매한 날보다 앞이면 판매한 날까지로 한다
      const dueDate = partner
        ? invoiceDueDate(dto.soldOn.slice(0, 7), [{ paymentDay: partner.defaultPaymentDay }], paymentDueMonth)
        : null;
      const sale = await tx.sale.create({
        data: {
          ...amounts,
          saleNo,
          soldOn,
          status: dto.shipLater ? 'WAITING' : 'SHIPPED',
          shippedOn: dto.shipLater ? null : soldOn,
          vatIncluded: saleVatIncluded,
          dueDate: dueDate && dueDate < soldOn ? soldOn : dueDate,
          paymentMethod: partner ? null : dto.paymentMethod,
          memo: dto.memo || null,
          partnerId: partner?.id,
          companyId,
          actorMemberId,
        },
      });
      await tx.saleItem.createMany({ data: lines.map((line) => ({ ...line, saleId: sale.id, companyId })) });
      if (!dto.shipLater) await this.takeOut(tx, member, sale);
      if (partner && dto.paymentMethod) {
        const { paymentMethod: method, bankAccountId } = dto;
        await this.payments.recordSale(tx, member, { ...sale, partnerId: partner.id }, { method, bankAccountId });
      }
      return sale.id;
    });
    return this.get(companyId, id);
  }

  // 최근에 등록한 판매부터
  async list(companyId: string, query: ListSalesDto): Promise<SaleList> {
    const contains = { contains: query.q, mode: 'insensitive' as const };
    const where: Prisma.SaleWhereInput = {
      companyId,
      status: query.status,
      partnerId: query.partnerId,
      ...(query.month && { soldOn: { gte: monthStart(query.month), lt: nextMonthStart(query.month) } }),
      ...(query.q && {
        OR: [
          { saleNo: contains },
          { partner: { name: contains } },
          { items: { some: { product: { name: contains } } } },
          { items: { some: { asset: { OR: [{ assetNo: contains }, { serialNo: contains }] } } } },
        ],
      }),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.sale.findMany({
        where,
        select: {
          ...SalesService.HEAD_SELECT,
          items: { select: { product: { select: { name: true } } }, orderBy: { sortOrder: 'asc' }, take: 1 },
          _count: { select: { items: true } },
        },
        orderBy: { saleNo: 'desc' },
        skip: (query.page - 1) * query.size,
        take: query.size,
      }),
      this.prisma.sale.count({ where }),
    ]);
    const items = rows.map(({ items: [first], _count, ...sale }) => ({
      ...this.toHead(sale),
      firstItemName: first.product.name,
      itemCount: _count.items,
    }));
    return { items, total, page: query.page, size: query.size };
  }

  // 지금 팔 수 있는 품목과 대기 중인 장비를 이름순으로. 재고가 없는 품목도 나중에 출고할 수 있어 보여 준다
  async sellables(companyId: string, query: ListSellablesDto): Promise<SellableList> {
    const contains = { contains: query.q, mode: 'insensitive' as const };
    const named = [{ name: contains }, { spec: contains }];
    const products: Prisma.ProductWhereInput = {
      companyId,
      isSellable: true,
      status: 'ACTIVE',
      trackingType: { not: 'SERIAL' },
      ...(query.q && { OR: named }),
    };
    const assets: Prisma.AssetWhereInput = {
      companyId,
      status: 'AVAILABLE',
      product: { isSellable: true },
      ...(query.q && { OR: [{ assetNo: contains }, { serialNo: contains }, { product: { OR: named } }] }),
    };
    const select = { name: true, spec: true, unit: true, defaultSalePrice: true } as const;
    const [productRows, productTotal, assetRows, assetTotal] = await this.prisma.$transaction([
      this.prisma.product.findMany({
        where: products,
        select: { id: true, trackingType: true, ...select, inventoryStock: { select: { quantity: true } } },
        orderBy: [{ name: 'asc' }, { createdAt: 'asc' }],
        take: query.size,
      }),
      this.prisma.product.count({ where: products }),
      this.prisma.asset.findMany({
        where: assets,
        select: { id: true, assetNo: true, serialNo: true, product: { select } },
        orderBy: [{ product: { name: 'asc' } }, { assetNo: 'asc' }],
        take: query.size,
      }),
      this.prisma.asset.count({ where: assets }),
    ]);
    const items = [
      ...productRows.map(({ trackingType, inventoryStock, ...product }) => ({
        ...product,
        asset: null,
        stock: trackingType === 'QUANTITY' ? (inventoryStock?.quantity ?? 0) : null,
      })),
      ...assetRows.map(({ id, assetNo, serialNo, product }) => ({
        id,
        ...product,
        asset: { assetNo, serialNo },
        stock: null,
      })),
    ].sort((a, b) => a.name.localeCompare(b.name, 'ko'));
    return { items: items.slice(0, query.size), total: productTotal + assetTotal };
  }

  async get(companyId: string, id: string): Promise<SaleDetail> {
    const sale = await this.prisma.sale.findFirst({ where: { id, companyId }, select: SalesService.DETAIL_SELECT });
    if (!sale) throw new NotFoundException('판매를 찾을 수 없습니다');
    return this.toHead(sale);
  }

  async ship(member: AuthMember, id: string, dto: ShipSaleDto): Promise<SaleDetail> {
    if (dto.shippedOn > todayInKorea()) throw new BadRequestException('앞으로의 날짜로는 출고할 수 없습니다');
    const shippedOn = new Date(dto.shippedOn);
    await this.prisma.$transaction(async (tx) => {
      const sale = await this.lockSale(tx, member.companyId, id);
      if (sale.status !== 'WAITING') throw new ConflictException('출고 전인 판매만 출고할 수 있습니다');
      if (shippedOn < sale.soldOn) throw new BadRequestException('출고일은 판매일보다 빠를 수 없습니다');
      await tx.sale.update({ where: { id }, data: { status: 'SHIPPED', shippedOn } });
      await this.takeOut(tx, member, sale);
    });
    return this.get(member.companyId, id);
  }

  // 출고한 판매면 재고와 장비 상태를 되돌린다. 판매 기록은 취소한 때와 직원을 남기고 지우지 않는다
  async cancel(member: AuthMember, id: string): Promise<SaleDetail> {
    const { companyId, memberId: canceledByMemberId } = member;
    await this.prisma.$transaction(async (tx) => {
      const sale = await this.lockSale(tx, companyId, id);
      if (sale.status === 'CANCELED') throw new ConflictException('이미 취소한 판매입니다');
      const paid = await tx.paymentAllocation.findFirst({ where: { saleId: id }, select: { id: true } });
      if (paid) throw new ConflictException('입금이 기록된 판매입니다. 입금을 먼저 취소하세요');
      await tx.sale.update({
        where: { id },
        data: { status: 'CANCELED', canceledAt: new Date(), canceledByMemberId },
      });
      if (sale.status === 'SHIPPED') await this.putBack(tx, member, sale);
    });
    return this.get(companyId, id);
  }

  // 받은 돈을 더해서 돌려준다
  private toHead<T extends Prisma.SaleGetPayload<{ select: typeof SalesService.HEAD_SELECT }>>({
    allocations,
    ...sale
  }: T) {
    const allocated = allocations.reduce((sum, allocation) => sum + allocation.amount, 0);
    const paidAmount = sale.partner || sale.status === 'CANCELED' ? allocated : sale.totalAmount;
    return { ...sale, paidAmount };
  }

  // 장비는 판매완료로, 수량 품목은 재고를 줄인다
  private async takeOut(tx: Prisma.TransactionClient, member: AuthMember, sale: Sale) {
    const { assets, others } = await this.findItems(tx, sale.id);
    for (const { assetId, asset } of assets) {
      await this.assetStatus.changeByDocument(tx, member, assetId!, {
        from: 'AVAILABLE',
        to: 'SOLD',
        source: { type: 'SALES_ORDER', id: sale.id },
        reason: `판매 ${sale.saleNo}`,
        error: `${asset!.assetNo}: 대기 중인 장비만 판매할 수 있습니다`,
      });
    }
    for (const { productId, quantity, product } of others) {
      // 등록한 뒤 한 대씩 관리하는 품목으로 바뀌었으면 어느 장비인지 알 수 없다
      if (product.trackingType === 'SERIAL') {
        throw new ConflictException(`${product.name}: 관리 방식이 바뀌었습니다. 취소하고 장비를 골라 다시 등록하세요`);
      }
      if (product.trackingType === 'QUANTITY') {
        await this.stocks.change(
          tx,
          member,
          {
            productId,
            quantityDelta: -quantity,
            reason: 'SALE',
            sourceType: 'SALES_ORDER',
            sourceId: sale.id,
            memo: `판매 ${sale.saleNo}`,
          },
          `${product.name}: `,
        );
      }
    }
  }

  // 출고할 때 바꾼 것만 되돌린다
  private async putBack(tx: Prisma.TransactionClient, member: AuthMember, sale: Sale) {
    const { assets } = await this.findItems(tx, sale.id);
    for (const { assetId, asset } of assets) {
      await this.assetStatus.revertByDocument(tx, member, assetId!, {
        from: 'SOLD',
        source: { type: 'SALES_ORDER', id: sale.id },
        reason: `판매 취소 ${sale.saleNo}`,
        error: `${asset!.assetNo}: 이 판매로 나간 장비가 아닙니다`,
      });
    }
    const movements = await tx.stockMovement.findMany({
      where: { companyId: sale.companyId, sourceType: 'SALES_ORDER', sourceId: sale.id },
      orderBy: { productId: 'asc' },
    });
    for (const { productId, quantityDelta } of movements) {
      await this.stocks.change(tx, member, {
        productId,
        quantityDelta: -quantityDelta,
        reason: 'SALE_RETURN',
        sourceType: 'SALES_ORDER',
        sourceId: sale.id,
        memo: `판매 취소 ${sale.saleNo}`,
      });
    }
  }

  // 자산과 재고를 늘 같은 순서로 잠그도록 id 순으로 돌려준다
  private async findItems(tx: Prisma.TransactionClient, saleId: string) {
    const items: ShippableItem[] = await tx.saleItem.findMany({
      where: { saleId },
      select: {
        productId: true,
        assetId: true,
        quantity: true,
        product: { select: { name: true, trackingType: true } },
        asset: { select: { assetNo: true } },
      },
      orderBy: [{ assetId: 'asc' }, { productId: 'asc' }],
    });
    return { assets: items.filter((item) => item.assetId), others: items.filter((item) => !item.assetId) };
  }

  // 이 회사의 판매할 수 있는 품목·장비인지 확인하고 금액을 계산한다
  // 나갈 수 있는 상태인지는 출고할 때 확인한다
  private async toLines(tx: Prisma.TransactionClient, companyId: string, items: SaleItemDto[]): Promise<SaleLine[]> {
    if (items.some((item) => !item.productId === !item.assetId)) {
      throw new BadRequestException('품목과 장비 중 하나만 골라야 합니다');
    }
    const assetIds = items.flatMap((item) => item.assetId ?? []);
    const productIds = [...new Set(items.flatMap((item) => item.productId ?? []))];
    if (new Set(assetIds).size !== assetIds.length) {
      throw new BadRequestException('같은 장비를 두 번 담을 수 없습니다');
    }
    if (items.some((item) => item.assetId && item.quantity !== 1)) {
      throw new BadRequestException('장비는 한 대씩 담아야 합니다');
    }

    const assets = await tx.asset.findMany({ where: { id: { in: assetIds }, companyId }, include: { product: true } });
    if (assets.length !== assetIds.length) throw new NotFoundException('자산을 찾을 수 없습니다');
    const products = await tx.product.findMany({ where: { id: { in: productIds }, companyId } });
    if (products.length !== productIds.length) throw new NotFoundException('품목을 찾을 수 없습니다');
    for (const product of [...assets.map((asset) => asset.product), ...products]) {
      if (!product.isSellable) throw new BadRequestException(`${product.name}: 판매하는 품목이 아닙니다`);
    }
    for (const product of products) {
      if (product.trackingType === 'SERIAL') throw new BadRequestException(`${product.name}: 판매할 장비를 고르세요`);
      if (product.status !== 'ACTIVE') throw new BadRequestException(`${product.name}: 단종한 품목입니다`);
    }
    for (const asset of assets) {
      if (asset.status === 'SOLD' || asset.status === 'DISPOSED') {
        throw new BadRequestException(`${asset.assetNo}: 이미 판매하거나 폐기한 장비입니다`);
      }
    }

    const productOf = new Map(assets.map((asset) => [asset.id, asset.productId]));
    return items.map(({ productId, assetId, quantity, unitPrice }, sortOrder) => ({
      productId: productId ?? productOf.get(assetId!)!,
      assetId: assetId ?? null,
      quantity,
      unitPrice,
      amount: quantity * unitPrice,
      sortOrder,
    }));
  }

  private async findPartner(tx: Prisma.TransactionClient, companyId: string, partnerId: string): Promise<Partner> {
    const partner = await tx.partner.findFirst({ where: { id: partnerId, companyId } });
    if (!partner) throw new NotFoundException('거래처를 찾을 수 없습니다');
    if (!partner.isCustomer || partner.status !== 'ACTIVE') {
      throw new BadRequestException('거래중인 매출 거래처에만 판매할 수 있습니다');
    }
    return partner;
  }

  // 판매에 쓰는 회사 설정과 다음 판매번호. 회사 행을 잠가 동시에 등록해도 번호가 겹치지 않는다
  private async lockCompany(tx: Prisma.TransactionClient, companyId: string) {
    await tx.$queryRaw`SELECT id FROM companies WHERE id = ${companyId}::uuid FOR NO KEY UPDATE`;
    const settings = await tx.company.findUniqueOrThrow({
      where: { id: companyId },
      select: { saleVatIncluded: true, paymentDueMonth: true },
    });
    const last = await tx.sale.findFirst({
      where: { companyId },
      orderBy: { saleNo: 'desc' },
      select: { saleNo: true },
    });
    return { ...settings, saleNo: nextDocumentNo(SalesService.NO_PREFIX, last?.saleNo) };
  }

  // 판매 행을 잠그고 읽는다. 출고와 취소가 겹쳐도 한 번만 처리한다
  private async lockSale(tx: Prisma.TransactionClient, companyId: string, id: string): Promise<Sale> {
    await tx.$queryRaw`SELECT id FROM sales WHERE id = ${id}::uuid AND company_id = ${companyId}::uuid FOR UPDATE`;
    const sale = await tx.sale.findFirst({ where: { id, companyId } });
    if (!sale) throw new NotFoundException('판매를 찾을 수 없습니다');
    return sale;
  }
}
