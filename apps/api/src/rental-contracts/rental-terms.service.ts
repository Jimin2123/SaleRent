import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';

import { ProrationMethodDto } from '../companies/dto/proration-method.dto.js';
import type { AuthMember } from '../interfaces/auth.interface.js';
import type { RentalContractDetail } from '../interfaces/rental-contract.interface.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { currentMonth, monthStart } from '../utils/rental-fee.util.js';
import { assertNotInvoiced } from '../utils/rental-invoice.util.js';
import { ChangeFeesDto } from './dto/change-fees.dto.js';
import { ChangeInspectionDto } from './dto/change-inspection.dto.js';
import { ExtendContractDto } from './dto/extend-contract.dto.js';
import { RentalContractsService } from './rental-contracts.service.js';

// 진행 중인 계약의 조건 변경 (연장, 요금, 계산 방식, 점검 주기). 작성 중이면 계약 수정으로 바꾼다
@Injectable()
export class RentalTermsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly contracts: RentalContractsService,
  ) {}

  async extend(companyId: string, contractId: string, dto: ExtendContractDto): Promise<RentalContractDetail> {
    await this.prisma.$transaction(async (tx) => {
      const contract = await this.contracts.lockActive(tx, companyId, contractId);
      const endDate = new Date(dto.endDate);
      if (endDate <= contract.endDate) throw new BadRequestException('새 만기일은 지금 만기일보다 뒤여야 합니다');
      await tx.rentalContract.update({ where: { id: contractId }, data: { endDate } });
    });
    return this.contracts.get(companyId, contractId);
  }

  // 아직 확정하지 않은 청구서부터 새 방식으로 계산한다
  async changeProration(companyId: string, contractId: string, dto: ProrationMethodDto): Promise<RentalContractDetail> {
    await this.prisma.$transaction(async (tx) => {
      await this.contracts.lockActive(tx, companyId, contractId);
      await tx.rentalContract.update({ where: { id: contractId }, data: { prorationMethod: dto.prorationMethod } });
    });
    return this.contracts.get(companyId, contractId);
  }

  // 점검할 날은 보내지 않으면 그대로 두고, 점검하지 않으면 비운다
  async changeInspectionCycle(
    companyId: string,
    contractId: string,
    dto: ChangeInspectionDto,
  ): Promise<RentalContractDetail> {
    await this.prisma.$transaction(async (tx) => {
      await this.contracts.lockActive(tx, companyId, contractId);
      const { inspectionMonths } = dto;
      const inspectionDay = inspectionMonths === null ? null : dto.inspectionDay;
      await tx.rentalContract.update({ where: { id: contractId }, data: { inspectionMonths, inspectionDay } });
    });
    return this.contracts.get(companyId, contractId);
  }

  // 지난달까지의 요금은 청구한 근거라 바꾸지 않고, 적용 월과 함께 새로 쌓는다
  async changeFees(member: AuthMember, contractId: string, dto: ChangeFeesDto): Promise<RentalContractDetail> {
    if (dto.effectiveMonth < currentMonth()) throw new BadRequestException('지난달 요금은 바꿀 수 없습니다');
    this.contracts.assertFeePairs(dto.items);
    const effectiveMonth = monthStart(dto.effectiveMonth);
    await this.prisma.$transaction(async (tx) => {
      const contract = await this.contracts.lockActive(tx, member.companyId, contractId);
      await assertNotInvoiced(tx, contract.partnerId, effectiveMonth);
      const items = await tx.rentalContractItem.findMany({
        where: { ...RentalContractsService.OPEN_ITEM, contractId, id: { in: dto.items.map((item) => item.itemId) } },
      });
      if (items.length !== dto.items.length) throw new NotFoundException('이 계약에서 쓰고 있는 장비가 아닙니다');
      const current = new Map(items.map((item) => [item.id, item]));
      for (const { itemId, ...input } of dto.items) {
        const item = current.get(itemId);
        // 나간 장비는 출고 카운터가 있는 색만 검침할 수 있다
        if (
          (item?.monoIncluded === null) !== (input.monoIncluded == null) ||
          (item?.colorIncluded === null) !== (input.colorIncluded == null)
        ) {
          throw new BadRequestException('요금을 바꿀 때 검침하는 색은 바꿀 수 없습니다');
        }
        const data = { ...input, actorMemberId: member.memberId };
        await tx.rentalContractItemFee.upsert({
          where: { itemId_effectiveMonth: { itemId, effectiveMonth } },
          create: { ...data, itemId, effectiveMonth, companyId: member.companyId },
          update: data,
        });
      }
      await this.contracts.assertPooledFees(tx, contract);
    });
    return this.contracts.get(member.companyId, contractId);
  }
}
