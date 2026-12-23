import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';

import { CurrentMember } from '../decorators/current-member.decorator.js';
import { CompanyGuard } from '../guards/company.guard.js';
import type { AuthMember } from '../interfaces/auth.interface.js';
import type { RentedItem, ServiceRequestDetail, ServiceRequestList } from '../interfaces/service-request.interface.js';
import { CreateServiceRequestDto } from './dto/create-service-request.dto.js';
import { CreateServiceVisitDto } from './dto/create-service-visit.dto.js';
import { ListRentedItemsDto } from './dto/list-rented-items.dto.js';
import { ListServiceRequestsDto } from './dto/list-service-requests.dto.js';
import { ReplaceServiceItemDto } from './dto/replace-service-item.dto.js';
import { ReturnServiceItemDto } from './dto/return-service-item.dto.js';
import { UpdateServiceChargeDto } from './dto/update-service-charge.dto.js';
import { UpdateServiceRequestDto } from './dto/update-service-request.dto.js';
import { ServiceRequestsService } from './service-requests.service.js';

// AS 접수와 방문 기록, 고장 난 장비의 회수와 교체. 회사 멤버 누구나
@UseGuards(CompanyGuard)
@Controller('service-requests')
export class ServiceRequestsController {
  constructor(private readonly requests: ServiceRequestsService) {}

  @Post()
  create(@CurrentMember() member: AuthMember, @Body() dto: CreateServiceRequestDto): Promise<ServiceRequestDetail> {
    return this.requests.create(member, dto);
  }

  @Get()
  list(@CurrentMember() member: AuthMember, @Query() query: ListServiceRequestsDto): Promise<ServiceRequestList> {
    return this.requests.list(member.companyId, query);
  }

  // 접수할 때 고를 장비. ':id'보다 먼저 두어야 한다
  @Get('rented-items')
  rentedItems(@CurrentMember() member: AuthMember, @Query() query: ListRentedItemsDto): Promise<RentedItem[]> {
    return this.requests.rentedItems(member.companyId, query.partnerId);
  }

  @Get(':id')
  get(@CurrentMember() member: AuthMember, @Param('id', ParseUUIDPipe) id: string): Promise<ServiceRequestDetail> {
    return this.requests.get(member.companyId, id);
  }

  @Patch(':id')
  update(
    @CurrentMember() member: AuthMember,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateServiceRequestDto,
  ): Promise<ServiceRequestDetail> {
    return this.requests.update(member.companyId, id, dto);
  }

  // 끝나기 전까지 받을 돈을 고친다
  @Put(':id/charge')
  updateCharge(
    @CurrentMember() member: AuthMember,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateServiceChargeDto,
  ): Promise<ServiceRequestDetail> {
    return this.requests.updateCharge(member.companyId, id, dto);
  }

  // 방문하기 전에 직접 진행 중으로 바꾼다
  @Post(':id/start')
  @HttpCode(200)
  start(@CurrentMember() member: AuthMember, @Param('id', ParseUUIDPipe) id: string): Promise<ServiceRequestDetail> {
    return this.requests.start(member.companyId, id);
  }

  @Post(':id/complete')
  @HttpCode(200)
  complete(@CurrentMember() member: AuthMember, @Param('id', ParseUUIDPipe) id: string): Promise<ServiceRequestDetail> {
    return this.requests.close(member, id, 'DONE');
  }

  @Post(':id/cancel')
  @HttpCode(200)
  cancel(@CurrentMember() member: AuthMember, @Param('id', ParseUUIDPipe) id: string): Promise<ServiceRequestDetail> {
    return this.requests.close(member, id, 'CANCELED');
  }

  // 잘못 완료하거나 취소한 접수를 다시 연다
  @Post(':id/reopen')
  @HttpCode(200)
  reopen(@CurrentMember() member: AuthMember, @Param('id', ParseUUIDPipe) id: string): Promise<ServiceRequestDetail> {
    return this.requests.reopen(member.companyId, id);
  }

  @Post(':id/visits')
  addVisit(
    @CurrentMember() member: AuthMember,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateServiceVisitDto,
  ): Promise<ServiceRequestDetail> {
    return this.requests.addVisit(member, id, dto);
  }

  // 고장 난 장비만 회수한다. 계약은 진행 중으로 남고, 대신할 장비는 나중에 replace로 보낸다
  @Post(':id/return')
  @HttpCode(200)
  return(
    @CurrentMember() member: AuthMember,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReturnServiceItemDto,
  ): Promise<ServiceRequestDetail> {
    return this.requests.return(member, id, dto);
  }

  // 회수와 함께 다른 장비로 교체하거나, 이미 회수한 장비 대신 보낸다
  @Post(':id/replace')
  @HttpCode(200)
  replace(
    @CurrentMember() member: AuthMember,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReplaceServiceItemDto,
  ): Promise<ServiceRequestDetail> {
    return this.requests.replace(member, id, dto);
  }

  // 잘못 적은 방문 기록은 지우고 다시 적는다. 그때 쓴 소모품은 재고로 돌아온다
  @Delete(':id/visits/:visitId')
  removeVisit(
    @CurrentMember() member: AuthMember,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('visitId', ParseUUIDPipe) visitId: string,
  ): Promise<ServiceRequestDetail> {
    return this.requests.removeVisit(member, id, visitId);
  }
}
