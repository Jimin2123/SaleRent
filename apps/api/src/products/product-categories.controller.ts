import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';

import { CurrentMember } from '../decorators/current-member.decorator.js';
import { Roles } from '../decorators/roles.decorator.js';
import type { ProductCategory } from '../generated/prisma/client.js';
import { CompanyGuard } from '../guards/company.guard.js';
import type { AuthMember } from '../interfaces/auth.interface.js';
import type { ProductCategoryTree } from '../interfaces/product.interface.js';
import { CreateProductCategoryDto } from './dto/create-product-category.dto.js';
import { UpdateProductCategoryDto } from './dto/update-product-category.dto.js';
import { ProductCategoriesService } from './product-categories.service.js';

// 조회는 회사 멤버 누구나, 만들기·수정은 매니저 이상
@UseGuards(CompanyGuard)
@Controller('product-categories')
export class ProductCategoriesController {
  constructor(private readonly categories: ProductCategoriesService) {}

  @Roles('MANAGER')
  @Post()
  create(@CurrentMember() member: AuthMember, @Body() dto: CreateProductCategoryDto): Promise<ProductCategory> {
    return this.categories.create(member.companyId, dto);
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
