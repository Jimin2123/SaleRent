import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';

import { CurrentMember } from '../decorators/current-member.decorator.js';
import { Roles } from '../decorators/roles.decorator.js';
import { CompanyGuard } from '../guards/company.guard.js';
import type { AssetHistoryItem, AssetList, AssetWithProduct } from '../interfaces/asset.interface.js';
import type { AuthMember } from '../interfaces/auth.interface.js';
import { AssetStatusService } from './asset-status.service.js';
import { AssetsService } from './assets.service.js';
import { ChangeAssetStatusDto } from './dto/change-asset-status.dto.js';
import { CreateAssetDto } from './dto/create-asset.dto.js';
import { ListAssetsDto } from './dto/list-assets.dto.js';
import { RevertAssetHistoryDto } from './dto/revert-asset-history.dto.js';
import { UpdateAssetDto } from './dto/update-asset.dto.js';

// 조회·등록·수정, 대기↔점검중 변경은 회사 멤버 누구나. 폐기·정정은 매니저 이상
@UseGuards(CompanyGuard)
@Controller('assets')
export class AssetsController {
  constructor(
    private readonly assets: AssetsService,
    private readonly status: AssetStatusService,
  ) {}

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

  // 폐기는 매니저 이상인지 서비스에서 확인한다 (바꿀 상태에 따라 권한이 달라서)
  @Post(':id/status')
  changeStatus(
    @CurrentMember() member: AuthMember,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ChangeAssetStatusDto,
  ): Promise<AssetWithProduct> {
    return this.status.change(member, id, dto);
  }

  @Get(':id/histories')
  histories(@CurrentMember() member: AuthMember, @Param('id', ParseUUIDPipe) id: string): Promise<AssetHistoryItem[]> {
    return this.status.histories(member.companyId, id);
  }

  @Roles('MANAGER')
  @Post(':id/histories/:historyId/revert')
  revert(
    @CurrentMember() member: AuthMember,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('historyId', ParseUUIDPipe) historyId: string,
    @Body() dto: RevertAssetHistoryDto,
  ): Promise<AssetWithProduct> {
    return this.status.revert(member, id, historyId, dto);
  }
}
