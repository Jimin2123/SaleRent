import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';

import { CurrentMember } from '../decorators/current-member.decorator.js';
import { CompanyGuard } from '../guards/company.guard.js';
import type { AuthMember } from '../interfaces/auth.interface.js';
import type { ServiceRequestDetail, ServiceRequestList } from '../interfaces/service-request.interface.js';
import { CreateServiceRequestDto } from './dto/create-service-request.dto.js';
import { ListServiceRequestsDto } from './dto/list-service-requests.dto.js';
import { UpdateServiceRequestDto } from './dto/update-service-request.dto.js';
import { ServiceRequestsService } from './service-requests.service.js';

// AS 접수. 회사 멤버 누구나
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
}
