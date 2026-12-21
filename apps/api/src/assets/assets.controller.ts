import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';

import { CurrentMember } from '../decorators/current-member.decorator.js';
import { CompanyGuard } from '../guards/company.guard.js';
import type { AssetList, AssetWithProduct } from '../interfaces/asset.interface.js';
import type { AuthMember } from '../interfaces/auth.interface.js';
import { AssetsService } from './assets.service.js';
import { CreateAssetDto } from './dto/create-asset.dto.js';
import { ListAssetsDto } from './dto/list-assets.dto.js';
import { UpdateAssetDto } from './dto/update-asset.dto.js';

// 조회·등록·수정은 회사 멤버 누구나
@UseGuards(CompanyGuard)
@Controller('assets')
export class AssetsController {
  constructor(private readonly assets: AssetsService) {}

  @Post()
  create(@CurrentMember() member: AuthMember, @Body() dto: CreateAssetDto): Promise<AssetWithProduct> {
    return this.assets.create(member, dto);
  }

  @Get()
  list(@CurrentMember() member: AuthMember, @Query() query: ListAssetsDto): Promise<AssetList> {
    return this.assets.list(member.companyId, query);
  }

  @Get(':id')
  get(@CurrentMember() member: AuthMember, @Param('id', ParseUUIDPipe) id: string): Promise<AssetWithProduct> {
    return this.assets.get(member.companyId, id);
  }

  @Patch(':id')
  update(
    @CurrentMember() member: AuthMember,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAssetDto,
  ): Promise<AssetWithProduct> {
    return this.assets.update(member.companyId, id, dto);
  }
}
