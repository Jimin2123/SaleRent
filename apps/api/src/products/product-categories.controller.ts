import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';

import { CurrentMember } from '../decorators/current-member.decorator.js';
import { Roles } from '../decorators/roles.decorator.js';
import type { ProductCategory } from '../generated/prisma/client.js';
import { CompanyGuard } from '../guards/company.guard.js';
import type { AuthMember } from '../interfaces/auth.interface.js';
import type { ProductCategorySummary, ProductCategoryTree } from '../interfaces/product.interface.js';
import { CreateProductCategoryDto } from './dto/create-product-category.dto.js';
import { SearchProductCategoriesDto } from './dto/search-product-categories.dto.js';
import { UpdateProductCategoryDto } from './dto/update-product-category.dto.js';
import { ProductCategoriesService } from './product-categories.service.js';

// 조회·만들기는 회사 멤버 누구나 (품목을 등록하면서 바로 만든다), 수정·사용 중지는 매니저 이상
@UseGuards(CompanyGuard)
@Controller('product-categories')
export class ProductCategoriesController {
  constructor(private readonly categories: ProductCategoriesService) {}

  @Post()
  create(@CurrentMember() member: AuthMember, @Body() dto: CreateProductCategoryDto): Promise<ProductCategory> {
    return this.categories.create(member.companyId, dto);
  }

  // 품목 등록 화면의 분류 고르기용. :id 경로보다 먼저 둔다
  @Get('search')
  search(
    @CurrentMember() member: AuthMember,
    @Query() query: SearchProductCategoriesDto,
  ): Promise<ProductCategorySummary[]> {
    return this.categories.search(member.companyId, query.q);
  }

  @Get()
  list(@CurrentMember() member: AuthMember): Promise<ProductCategoryTree[]> {
    return this.categories.list(member.companyId);
  }

  @Roles('MANAGER')
  @Patch(':id')
  update(
    @CurrentMember() member: AuthMember,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProductCategoryDto,
  ): Promise<ProductCategory> {
    return this.categories.update(member.companyId, id, dto);
  }
}
