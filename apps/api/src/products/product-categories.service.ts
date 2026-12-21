import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';

import type { ProductCategory } from '../generated/prisma/client.js';
import type { ProductCategorySummary, ProductCategoryTree } from '../interfaces/product.interface.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { isUniqueViolation } from '../utils/prisma.util.js';
import { CreateProductCategoryDto } from './dto/create-product-category.dto.js';
import { UpdateProductCategoryDto } from './dto/update-product-category.dto.js';

// 품목 분류. 대분류 > 중분류 2단계까지 (DB 제약으로 못 막아 여기서 검증)
@Injectable()
export class ProductCategoriesService {
  private static readonly ORDER_BY = [{ sortOrder: 'asc' }, { createdAt: 'asc' }] as const;
  // 키워드 검색 결과 최대 개수
  private static readonly SEARCH_LIMIT = 50;

  constructor(private readonly prisma: PrismaService) {}

  async create(companyId: string, dto: CreateProductCategoryDto): Promise<ProductCategory> {
    if (dto.parentId) {
      const parent = await this.findOwn(companyId, dto.parentId);
      if (parent.parentId) throw new BadRequestException('중분류 밑에는 분류를 만들 수 없습니다');
    }
    return this.prisma.productCategory.create({ data: { ...dto, companyId } }).catch(this.rethrowDuplicate);
  }

  // 대분류마다 중분류를 묶어 정렬 순서대로. 사용 중지한 분류도 포함한다
  list(companyId: string): Promise<ProductCategoryTree[]> {
    return this.prisma.productCategory.findMany({
      where: { companyId, parentId: null },
      orderBy: [...ProductCategoriesService.ORDER_BY],
      include: { children: { orderBy: [...ProductCategoriesService.ORDER_BY] } },
    });
  }

  // 사용 중인 분류 중 이름이나 대분류 이름에 키워드가 든 것, 이름순. 빈 키워드면 전체
  // 사용 중지한 대분류 밑 중분류는 뺀다
  search(companyId: string, q = ''): Promise<ProductCategorySummary[]> {
    const contains = { contains: q, mode: 'insensitive' as const };
    return this.prisma.productCategory.findMany({
      where: {
        companyId,
        isActive: true,
        AND: [
          { OR: [{ parentId: null }, { parent: { isActive: true } }] },
          { OR: [{ name: contains }, { parent: { name: contains } }] },
        ],
      },
      select: { id: true, name: true, parent: { select: { id: true, name: true } } },
      orderBy: { name: 'asc' },
      take: ProductCategoriesService.SEARCH_LIMIT,
    });
  }

  async update(companyId: string, id: string, dto: UpdateProductCategoryDto): Promise<ProductCategory> {
    await this.findOwn(companyId, id);
    return this.prisma.productCategory.update({ where: { id }, data: dto }).catch(this.rethrowDuplicate);
  }

  // 이 회사 분류가 아니면 404
  async findOwn(companyId: string, id: string): Promise<ProductCategory> {
    const category = await this.prisma.productCategory.findFirst({ where: { id, companyId } });
    if (!category) throw new NotFoundException('분류를 찾을 수 없습니다');
    return category;
  }

  // 같은 상위 분류 안 이름 중복 (uk_product_categories_company_parent_name, 대분류끼리 포함)
  private rethrowDuplicate(e: unknown): never {
    if (isUniqueViolation(e, 'uk_product_categories_company_parent_name')) {
      throw new ConflictException('같은 이름의 분류가 이미 있습니다');
    }
    throw e;
  }
}
