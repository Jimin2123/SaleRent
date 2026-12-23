import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';

import type { Prisma } from '../generated/prisma/client.js';
import type { AuthMember } from '../interfaces/auth.interface.js';
import type {
  StockChange,
  StockItem,
  StockList,
  StockMovementList,
  StockUseSource,
} from '../interfaces/stock.interface.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { AdjustStockDto } from './dto/adjust-stock.dto.js';
import { ListMovementsDto } from './dto/list-movements.dto.js';
import { ListStocksDto } from './dto/list-stocks.dto.js';
import { ReceiveStockDto } from './dto/receive-stock.dto.js';

// 수량 품목의 재고. 수량은 입출고 이력 합계와 항상 같게, 이력과 한 트랜잭션으로 바꾼다
// 다른 회사 품목은 404
@Injectable()
export class StocksService {
  private static readonly PRODUCT_SELECT = {
    id: true,
    name: true,
    spec: true,
    unit: true,
    status: true,
    defaultSalePrice: true,
    category: { select: { id: true, name: true, parent: { select: { id: true, name: true } } } },
  } satisfies Prisma.ProductSelect;

  constructor(private readonly prisma: PrismaService) {}

  async list(companyId: string, query: ListStocksDto): Promise<StockList> {
    const where: Prisma.ProductWhereInput = {
      companyId,
      trackingType: 'QUANTITY',
      status: query.status,
      ...(query.categoryId && {
        OR: [{ categoryId: query.categoryId }, { category: { parentId: query.categoryId } }],
      }),
      ...(query.q && {
        AND: {
          OR: [
            { name: { contains: query.q, mode: 'insensitive' as const } },
            { spec: { contains: query.q, mode: 'insensitive' as const } },
          ],
        },
      }),
    };
    const [products, total] = await this.prisma.$transaction([
      this.prisma.product.findMany({
        where,
        select: { ...StocksService.PRODUCT_SELECT, inventoryStock: { select: { quantity: true } } },
        orderBy: [{ name: 'asc' }, { createdAt: 'asc' }],
        skip: (query.page - 1) * query.size,
        take: query.size,
      }),
      this.prisma.product.count({ where }),
    ]);
    const items = products.map(({ inventoryStock, ...product }) => ({
      product,
      quantity: inventoryStock?.quantity ?? 0,
    }));
    return { items, total, page: query.page, size: query.size };
  }

  async get(companyId: string, productId: string): Promise<StockItem> {
    const product = await this.prisma.product.findFirst({
      where: { id: productId, companyId, trackingType: 'QUANTITY' },
      select: { ...StocksService.PRODUCT_SELECT, inventoryStock: { select: { quantity: true } } },
    });
    if (!product) throw new NotFoundException('수량으로 관리하는 품목을 찾을 수 없습니다');
    const { inventoryStock, ...rest } = product;
    return { product: rest, quantity: inventoryStock?.quantity ?? 0 };
  }

  async receive(
    member: AuthMember,
    productId: string,
    { quantity, unitPrice, memo }: ReceiveStockDto,
  ): Promise<StockItem> {
    const { companyId } = member;
    await this.get(companyId, productId);
    await this.prisma.$transaction(async (tx) => {
      await this.change(tx, member, {
        productId,
        quantityDelta: quantity,
        reason: 'PURCHASE',
        sourceType: 'MANUAL',
        memo: memo || null,
      });
      if (unitPrice != null) {
        await tx.product.update({ where: { id: productId }, data: { lastPurchasePrice: unitPrice } });
      }
    });
    return this.get(companyId, productId);
  }

  async adjust(member: AuthMember, productId: string, dto: AdjustStockDto): Promise<StockItem> {
    const { companyId } = member;
    await this.get(companyId, productId);
    if (dto.reason === 'DISPOSAL' && dto.quantityDelta > 0) {
      throw new BadRequestException('폐기는 수량을 줄이기만 합니다');
    }
    await this.prisma.$transaction((tx) =>
      this.change(tx, member, { ...dto, productId, sourceType: 'MANUAL', memo: dto.memo || null }),
    );
    return this.get(companyId, productId);
  }

  // 최신순
  async movements(companyId: string, productId: string, query: ListMovementsDto): Promise<StockMovementList> {
    await this.get(companyId, productId);
    const where = { productId, companyId };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.stockMovement.findMany({
        where,
        include: { actorMember: { select: { id: true, user: { select: { name: true } } } } },
        orderBy: { createdAt: 'desc' },
        skip: (query.page - 1) * query.size,
        take: query.size,
      }),
      this.prisma.stockMovement.count({ where }),
    ]);
    return { items, total, page: query.page, size: query.size };
  }

  // 방문해서 쓴 소모품을 재고에서 뺀다. 재고를 늘 같은 순서로 잠그도록 id 순으로 처리하고, 쓴 품목을 돌려준다
  async use(
    tx: Prisma.TransactionClient,
    member: AuthMember,
    parts: { productId: string; quantity: number }[],
    source: StockUseSource & { memo: string },
  ) {
    const quantities = new Map(parts.map((part) => [part.productId, part.quantity]));
    const products = await tx.product.findMany({
      where: {
        id: { in: [...quantities.keys()] },
        companyId: member.companyId,
        trackingType: 'QUANTITY',
        status: 'ACTIVE',
      },
      select: { id: true, name: true, defaultSalePrice: true },
      orderBy: { id: 'asc' },
    });
    if (products.length !== parts.length) {
      throw new BadRequestException('수량으로 관리하고 단종하지 않은 품목만 쓸 수 있습니다');
    }
    for (const { id: productId, name } of products) {
      const quantityDelta = -quantities.get(productId)!;
      await this.change(tx, member, { ...source, productId, quantityDelta, reason: 'SERVICE_USE' }, `${name}: `);
    }
    return products;
  }

  // 지운 기록에서 쓴 소모품을 재고로 되돌린다
  async restore(tx: Prisma.TransactionClient, member: AuthMember, source: StockUseSource): Promise<void> {
    const used = await tx.stockMovement.findMany({
      where: { companyId: member.companyId, ...source },
      orderBy: { productId: 'asc' },
    });
    for (const { productId, quantityDelta, memo } of used) {
      await this.change(tx, member, {
        ...source,
        productId,
        quantityDelta: -quantityDelta,
        reason: 'SERVICE_USE_CANCEL',
        memo,
      });
    }
  }

  // 재고 행을 잠그고 바꿔서, 동시에 바꿔도 수량과 이력 합계가 어긋나지 않는다
  // errorPrefix는 재고가 부족할 때 문구 앞에 붙인다 (여러 품목을 한 번에 바꿀 때 어느 품목인지)
  async change(
    tx: Prisma.TransactionClient,
    member: AuthMember,
    { productId, ...movement }: StockChange,
    errorPrefix = '',
  ): Promise<void> {
    const { companyId, memberId: actorMemberId } = member;
    // 첫 입출고면 0개 행을 만든 뒤 잠근다
    // 충돌 대상을 정하지 않는다: 이 행에는 PK 말고 (product_id, company_id) 유니크도 있어서
    // ON CONFLICT (product_id)로 두면 동시 INSERT가 그쪽에서 부딪혀 23505로 실패한다
    await tx.$executeRaw`
      INSERT INTO inventory_stocks (product_id, company_id, quantity, updated_at)
      VALUES (${productId}::uuid, ${companyId}::uuid, 0, now())
      ON CONFLICT DO NOTHING`;
    const [row] = await tx.$queryRaw<{ quantity: number }[]>`
      SELECT quantity FROM inventory_stocks WHERE product_id = ${productId}::uuid FOR UPDATE`;
    const quantity = (row?.quantity ?? 0) + movement.quantityDelta;
    if (quantity < 0) throw new BadRequestException(`${errorPrefix}재고가 부족합니다 (지금 ${row?.quantity ?? 0}개)`);
    await tx.inventoryStock.update({ where: { productId }, data: { quantity } });
    await tx.stockMovement.create({ data: { ...movement, companyId, productId, actorMemberId } });
  }
}
