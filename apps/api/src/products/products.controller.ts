import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';

import { CurrentMember } from '../decorators/current-member.decorator.js';
import { Roles } from '../decorators/roles.decorator.js';
import { CompanyGuard } from '../guards/company.guard.js';
import type { AuthMember } from '../interfaces/auth.interface.js';
import type { ProductList, ProductWithCategory } from '../interfaces/product.interface.js';
import { CreateProductDto } from './dto/create-product.dto.js';
import { ListProductsDto } from './dto/list-products.dto.js';
import { UpdateProductStatusDto } from './dto/update-product-status.dto.js';
import { UpdateProductDto } from './dto/update-product.dto.js';
import { ProductsService } from './products.service.js';

// 조회·등록·수정은 회사 멤버 누구나, 단종·다시 판매는 매니저 이상
@UseGuards(CompanyGuard)
@Controller('products')
export class ProductsController {
  constructor(private readonly products: ProductsService) {}

  @Post()
  create(@CurrentMember() member: AuthMember, @Body() dto: CreateProductDto): Promise<ProductWithCategory> {
    return this.products.create(member.companyId, dto);
  }

  @Get()
  list(@CurrentMember() member: AuthMember, @Query() query: ListProductsDto): Promise<ProductList> {
    return this.products.list(member.companyId, query);
  }

  @Get(':id')
  get(@CurrentMember() member: AuthMember, @Param('id', ParseUUIDPipe) id: string): Promise<ProductWithCategory> {
    return this.products.get(member.companyId, id);
  }

  @Patch(':id')
  update(
    @CurrentMember() member: AuthMember,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProductDto,
  ): Promise<ProductWithCategory> {
    return this.products.update(member.companyId, id, dto);
  }

  @Roles('MANAGER')
  @Patch(':id/status')
  updateStatus(
    @CurrentMember() member: AuthMember,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProductStatusDto,
  ): Promise<ProductWithCategory> {
    return this.products.updateStatus(member.companyId, id, dto.status);
  }
}
