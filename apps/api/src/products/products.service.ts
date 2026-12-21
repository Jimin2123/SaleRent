import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';

import type { Prisma, Product } from '../generated/prisma/client.js';
import type { ProductStatus } from '../generated/prisma/enums.js';
import type { ProductList, ProductUsage, ProductWithCategory } from '../interfaces/product.interface.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { isUniqueViolation } from '../utils/prisma.util.js';
import { CreateProductDto } from './dto/create-product.dto.js';
import { ListProductsDto } from './dto/list-products.dto.js';
import { UpdateProductDto } from './dto/update-product.dto.js';
import { ProductCategoriesService } from './product-categories.service.js';

// 품목 마스터. 모든 조회·수정은 companyId로 범위를 좁히고, 다른 회사 품목은 404
@Injectable()
export class ProductsService {
  private static readonly CATEGORY_INCLUDE = {
    category: { select: { id: true, name: true, parent: { select: { id: true, name: true } } } },
  } satisfies Prisma.ProductInclude;

  constructor(
    private readonly prisma: PrismaService,
    private readonly categories: ProductCategoriesService,
  ) {}

  async create(companyId: string, dto: CreateProductDto): Promise<ProductWithCategory> {
    const isRentable = dto.isRentable ?? false;
    const isSellable = dto.isSellable ?? false;
    this.assertUsage({ ...dto, isRentable, isSellable });
    await this.assertCategory(companyId, dto.categoryId);
    return this.prisma.product
      .create({
        data: { ...dto, isRentable, isSellable, companyId },
        include: ProductsService.CATEGORY_INCLUDE,
      })
      .catch(this.rethrowDuplicate);
  }

  async list(companyId: string, query: ListProductsDto): Promise<ProductList> {
    const where: Prisma.ProductWhereInput = {
      companyId,
      productType: query.productType,
      trackingType: query.trackingType,
      status: query.status,
      ...(query.categoryId && {
        OR: [{ categoryId: query.categoryId }, { category: { parentId: query.categoryId } }],
      }),
      ...(query.q && {
        AND: {
          OR: [
            { code: { contains: query.q, mode: 'insensitive' as const } },
            { name: { contains: query.q, mode: 'insensitive' as const } },
            { spec: { contains: query.q, mode: 'insensitive' as const } },
          ],
        },
      }),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.product.findMany({
        where,
        include: ProductsService.CATEGORY_INCLUDE,
        orderBy: [{ name: 'asc' }, { code: 'asc' }],
        skip: (query.page - 1) * query.size,
        take: query.size,
      }),
      this.prisma.product.count({ where }),
    ]);
    return { items, total, page: query.page, size: query.size };
  }

  async get(companyId: string, id: string): Promise<ProductWithCategory> {
    const product = await this.prisma.product.findFirst({
      where: { id, companyId },
      include: ProductsService.CATEGORY_INCLUDE,
    });
    if (!product) throw new NotFoundException('품목을 찾을 수 없습니다');
    return product;
  }

  async update(companyId: string, id: string, dto: UpdateProductDto): Promise<ProductWithCategory> {
    const current = await this.findOwn(companyId, id);
    this.assertUsage({
      productType: dto.productType ?? current.productType,
      trackingType: dto.trackingType ?? current.trackingType,
      isRentable: dto.isRentable ?? current.isRentable,
      isSellable: dto.isSellable ?? current.isSellable,
    });
    const typeChanged =
      (dto.productType !== undefined && dto.productType !== current.productType) ||
      (dto.trackingType !== undefined && dto.trackingType !== current.trackingType);
    if (typeChanged && (await this.hasStockOrAssets(id))) {
      throw new BadRequestException('자산이나 재고 이력이 있는 품목은 종류·관리 방식을 바꿀 수 없습니다');
    }
    if (dto.categoryId !== undefined && dto.categoryId !== current.categoryId) {
      await this.assertCategory(companyId, dto.categoryId);
    }
    return this.prisma.product
      .update({ where: { id }, data: dto, include: ProductsService.CATEGORY_INCLUDE })
      .catch(this.rethrowDuplicate);
  }

  async updateStatus(companyId: string, id: string, status: ProductStatus): Promise<ProductWithCategory> {
    await this.findOwn(companyId, id);
    return this.prisma.product.update({ where: { id }, data: { status }, include: ProductsService.CATEGORY_INCLUDE });
  }

  // 이 회사 품목이 아니면 404. 자산·재고도 이걸로 회사 범위를 좁힌다
  async findOwn(companyId: string, id: string): Promise<Product> {
    const product = await this.prisma.product.findFirst({ where: { id, companyId } });
    if (!product) throw new NotFoundException('품목을 찾을 수 없습니다');
    return product;
  }

  private async hasStockOrAssets(productId: string): Promise<boolean> {
    const [asset, movement] = await Promise.all([
      this.prisma.asset.findFirst({ where: { productId }, select: { id: true } }),
      this.prisma.stockMovement.findFirst({ where: { productId }, select: { id: true } }),
    ]);
    return Boolean(asset || movement);
  }

  // 새로 넣는 분류는 이 회사의 사용 중인 분류만 (다른 회사 분류는 404)
  private async assertCategory(companyId: string, categoryId: string) {
    const category = await this.categories.findOwn(companyId, categoryId);
    if (!category.isActive) throw new BadRequestException('사용 중지한 분류에는 넣을 수 없습니다');
  }

  // products의 CHECK 제약과 같은 규칙. DB 오류 전에 400으로 알려 준다
  private assertUsage(usage: ProductUsage) {
    if ((usage.productType === 'SERVICE') !== (usage.trackingType === 'NONE')) {
      throw new BadRequestException('서비스 품목만 실물 없음으로 관리합니다');
    }
    if (usage.isRentable && usage.trackingType !== 'SERIAL') {
      throw new BadRequestException('렌탈 품목은 한 대씩 관리해야 합니다');
    }
    if (!usage.isRentable && !usage.isSellable) {
      throw new BadRequestException('렌탈과 판매 중 하나 이상 선택해야 합니다');
    }
  }

  private rethrowDuplicate(e: unknown): never {
    if (isUniqueViolation(e, 'uk_products_company_code')) {
      throw new ConflictException('같은 코드의 품목이 이미 있습니다');
    }
    throw e;
  }
}
