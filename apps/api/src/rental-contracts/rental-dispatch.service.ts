import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';

import { AssetStatusService } from '../assets/asset-status.service.js';
import type { Prisma, RentalContract, RentalContractItem } from '../generated/prisma/client.js';
import type { AuthMember } from '../interfaces/auth.interface.js';
import type { RentalContractDetail } from '../interfaces/rental-contract.interface.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { assertCounters, isCounterBelow } from '../utils/counter.util.js';
import { todayInKorea } from '../utils/date.util.js';
import { feeAt, monthStart, toFee } from '../utils/rental-fee.util.js';
import { assertNotInvoiced } from '../utils/rental-invoice.util.js';
import { CancelDispatchDto } from './dto/cancel-dispatch.dto.js';
import { CountersDto } from './dto/counters.dto.js';
import { MoveItemsDto } from './dto/move-items.dto.js';
import { ReplaceItemDto } from './dto/replace-item.dto.js';
import { TerminateContractDto } from './dto/terminate-contract.dto.js';
import { RentalContractsService } from './rental-contracts.service.js';

// 계약 장비의 출고·반납·교체·해지. 계약과 자산 상태·이력을 한 트랜잭션으로 함께 바꾼다
// 잠그는 순서는 늘 계약(재계약이면 새 계약 → 이전 계약) → 자산(id 순)이라 여러 요청이 겹쳐도 서로 기다리다 멈추지 않는다
@Injectable()
export class RentalDispatchService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly contracts: RentalContractsService,
    private readonly assetStatus: AssetStatusService,
  ) {}

  // 대기 중인 장비를 내보낸다. 첫 장비가 나가면 계약이 진행 중이 된다
  // 재계약이고 이전 계약에서 나가 있는 장비면 반납 없이 이 계약으로 넘긴다
  async dispatch(member: AuthMember, contractId: string, dto: MoveItemsDto): Promise<RentalContractDetail> {
    this.assertNotFuture(dto.date);
    await this.prisma.$transaction(async (tx) => {
      const contract = await this.contracts.lockOwn(tx, member.companyId, contractId);
      if (contract.status !== 'DRAFT' && contract.status !== 'ACTIVE') {
        throw new BadRequestException('작성 중이거나 진행 중인 계약만 출고할 수 있습니다');
      }
      await assertNotInvoiced(tx, contract.partnerId, monthStart(dto.date.slice(0, 7)));
      const previous =
        contract.renewedFromId && (await this.contracts.lockOwn(tx, member.companyId, contract.renewedFromId));
      const carried = previous ? await this.findOutItems(tx, previous.id) : [];
      for (const { item, counters } of await this.findItems(tx, contractId, dto)) {
        if (item.dispatchedAt) throw new BadRequestException('이미 출고한 장비가 있습니다');
        if (item.terminatedAt) throw new BadRequestException('해지한 장비는 출고할 수 없습니다');
        const old = carried.find((line) => line.assetId === item.assetId);
        if (old) {
          await this.carryOver(tx, old, item, dto.date, counters);
          continue;
        }
        await this.sendOut(tx, member, contract, item.assetId);
        await tx.rentalContractItem.update({
          where: { id: item.id },
          data: { dispatchedAt: new Date(dto.date), ...this.startCounters(item, counters) },
        });
      }
      if (contract.status === 'DRAFT') {
        await tx.rentalContract.update({ where: { id: contractId }, data: { status: 'ACTIVE' } });
      }
      // 이전 계약에 남은 장비가 없으면 종료한다. 넘기지 않은 장비는 이전 계약에서 해지한다
      if (previous && carried.length > 0 && (await this.findOutItems(tx, previous.id)).length === 0) {
        await this.end(tx, previous.id, dto.date, '재계약');
      }
    });
    return this.contracts.get(member.companyId, contractId);
  }

  // 돌아온 장비는 점검중이 된다. 모두 반납해도 계약은 진행 중으로 둔다
  async return(member: AuthMember, contractId: string, dto: MoveItemsDto): Promise<RentalContractDetail> {
    await this.prisma.$transaction((tx) => this.returnItems(tx, member, contractId, dto, '반납'));
    return this.contracts.get(member.companyId, contractId);
  }

  // AS에서도 접수와 한 트랜잭션으로 부른다
  async returnItems(
    tx: Prisma.TransactionClient,
    member: AuthMember,
    contractId: string,
    dto: MoveItemsDto,
    reason: string,
  ) {
    this.assertNotFuture(dto.date);
    const contract = await this.contracts.lockOwn(tx, member.companyId, contractId);
    for (const { item, counters } of await this.findItems(tx, contractId, dto)) {
      await this.takeBack(tx, member, contract, item, dto.date, counters, reason);
    }
  }

  // 고른 장비를 계약에서 뺀다. 나가 있는 장비는 반납도 함께 한다. 남은 장비가 없으면 계약을 종료한다
  async terminate(member: AuthMember, contractId: string, dto: TerminateContractDto): Promise<RentalContractDetail> {
    this.assertNotFuture(dto.date);
    const reason = dto.reason ? `해지: ${dto.reason}` : '해지';
    await this.prisma.$transaction(async (tx) => {
      const contract = await this.contracts.lockActive(tx, member.companyId, contractId);
      for (const { item, counters } of await this.findItems(tx, contractId, dto)) {
        await this.assertOpen(tx, item);
        if (item.dispatchedAt && !item.returnedAt) {
          await this.takeBack(tx, member, contract, item, dto.date, counters, reason);
        } else {
          assertCounters({ monoIncluded: null, colorIncluded: null }, counters);
          if (item.returnedAt && new Date(dto.date) < item.returnedAt) {
            throw new BadRequestException('해지일은 반납일보다 빠를 수 없습니다');
          }
        }
        await tx.rentalContractItem.update({ where: { id: item.id }, data: { terminatedAt: new Date(dto.date) } });
      }
      const left = await tx.rentalContractItem.count({ where: { contractId, ...RentalContractsService.OPEN_ITEM } });
      if (left === 0) await this.end(tx, contractId, dto.date, dto.reason);
    });
    return this.contracts.get(member.companyId, contractId);
  }

  // 앞 장비를 반납하고 새 장비를 같은 장소·요금의 새 줄로 내보낸다
  // 이미 반납한 장비면 새 장비만 내보낸다. 수리를 마친 같은 장비를 다시 보내도 된다
  async replace(
    member: AuthMember,
    contractId: string,
    itemId: string,
    dto: ReplaceItemDto,
  ): Promise<RentalContractDetail> {
    await this.prisma.$transaction((tx) => this.replaceItem(tx, member, contractId, itemId, dto));
    return this.contracts.get(member.companyId, contractId);
  }

  // AS에서도 접수와 한 트랜잭션으로 부른다
  async replaceItem(
    tx: Prisma.TransactionClient,
    member: AuthMember,
    contractId: string,
    itemId: string,
    dto: ReplaceItemDto,
  ) {
    this.assertNotFuture(dto.date);
    const contract = await this.contracts.lockOwn(tx, member.companyId, contractId);
    await assertNotInvoiced(tx, contract.partnerId, monthStart(dto.date.slice(0, 7)));
    const item = await this.findItem(tx, contractId, itemId);
    if (item.returnedAt) {
      await this.assertReplaceable(tx, contract, item, dto);
    } else if (dto.assetId === item.assetId) {
      throw new BadRequestException('다른 장비로만 교체할 수 있습니다');
    }
    await this.contracts.assertAssets(tx, member.companyId, [dto.assetId]);
    // 두 자산을 id 순으로 먼저 잠근다
    await this.assetStatus.lock(tx, member.companyId, [item.assetId, dto.assetId]);

    const reason = dto.reason ? `교체: ${dto.reason}` : '교체';
    if (!item.returnedAt) await this.takeBack(tx, member, contract, item, dto.date, dto.returned ?? {}, reason);
    await this.sendOut(tx, member, contract, dto.assetId, reason);
    // 요금은 교체한 달의 요금부터 이어받고, 그 뒤로 정해 둔 변경도 옮긴다
    const month = monthStart(dto.date.slice(0, 7));
    const feeChanges = await tx.rentalContractItemFee.findMany({ where: { itemId: item.id } });
    const created = await tx.rentalContractItem.create({
      data: {
        contractId,
        companyId: item.companyId,
        partnerId: item.partnerId,
        siteId: item.siteId,
        sortOrder: item.sortOrder,
        ...feeAt({ ...item, feeChanges }, month),
        assetId: dto.assetId,
        replacesId: item.id,
        dispatchedAt: new Date(dto.date),
        ...this.startCounters(item, dto.dispatched),
      },
    });
    await tx.rentalContractItemFee.createMany({
      data: feeChanges
        .filter((change) => change.effectiveMonth > month)
        .map((change) => ({
          ...toFee(change),
          effectiveMonth: change.effectiveMonth,
          actorMemberId: change.actorMemberId,
          companyId: change.companyId,
          itemId: created.id,
        })),
    });
  }

  // 잘못한 출고를 없던 일로 한다. 자산 이력은 지우지 않고 되돌린 줄을 새로 남긴다
  // 남은 출고 기록이 하나도 없으면 계약은 다시 작성 중이 된다
  async cancelDispatch(
    member: AuthMember,
    contractId: string,
    itemId: string,
    dto: CancelDispatchDto,
  ): Promise<RentalContractDetail> {
    await this.prisma.$transaction(async (tx) => {
      const contract = await this.contracts.lockOwn(tx, member.companyId, contractId);
      const item = await this.findItem(tx, contractId, itemId);
      this.assertOut(item);
      await assertNotInvoiced(tx, contract.partnerId, item.dispatchedAt!);
      if (item.replacesId) {
        throw new BadRequestException('교체로 나간 장비는 출고를 취소할 수 없습니다. 다시 교체하세요');
      }
      if ((await tx.rentalMeterReading.count({ where: { itemId: item.id } })) > 0) {
        throw new BadRequestException('검침한 장비는 출고를 취소할 수 없습니다. 검침을 먼저 지우세요');
      }
      if ((await tx.serviceRequest.count({ where: { rentalItemId: item.id } })) > 0) {
        throw new BadRequestException('AS를 접수한 장비는 출고를 취소할 수 없습니다');
      }
      await this.assetStatus.revertByDocument(tx, member, item.assetId, {
        from: 'RENTED',
        source: { type: 'RENTAL_CONTRACT', id: contract.id },
        error: '이 계약으로 출고한 장비가 아닙니다',
        reason: dto.reason ? `출고 취소: ${dto.reason}` : '출고 취소',
      });
      await tx.rentalContractItem.update({
        where: { id: item.id },
        data: { dispatchedAt: null, monoStart: null, colorStart: null },
      });
      const dispatched = await tx.rentalContractItem.count({ where: { contractId, dispatchedAt: { not: null } } });
      if (dispatched === 0) await tx.rentalContract.update({ where: { id: contractId }, data: { status: 'DRAFT' } });
    });
    return this.contracts.get(member.companyId, contractId);
  }

  // 이미 반납한 장비를 대신할 수 있는지 확인한다
  private async assertReplaceable(
    tx: Prisma.TransactionClient,
    contract: RentalContract,
    item: RentalContractItem,
    dto: ReplaceItemDto,
  ) {
    if (contract.status !== 'ACTIVE') throw new BadRequestException('진행 중인 계약만 교체할 수 있습니다');
    if (dto.returned) throw new BadRequestException('이미 반납한 장비의 카운터는 넣을 수 없습니다');
    if (item.returnedAt && new Date(dto.date) < item.returnedAt) {
      throw new BadRequestException('출고일은 앞 장비의 반납일보다 빠를 수 없습니다');
    }
    await this.assertOpen(tx, item);
  }

  private async assertOpen(tx: Prisma.TransactionClient, item: RentalContractItem) {
    if (item.terminatedAt) throw new BadRequestException('이미 해지한 장비입니다');
    const replaced = await tx.rentalContractItem.count({ where: { contractId: item.contractId, replacesId: item.id } });
    if (replaced > 0) throw new BadRequestException('이미 다른 장비로 교체했습니다');
  }

  private async end(tx: Prisma.TransactionClient, contractId: string, date: string, reason?: string) {
    await tx.rentalContract.update({
      where: { id: contractId },
      data: { status: 'ENDED', endedAt: new Date(date), endReason: reason || null },
    });
  }

  private findOutItems(tx: Prisma.TransactionClient, contractId: string): Promise<RentalContractItem[]> {
    return tx.rentalContractItem.findMany({ where: { contractId, dispatchedAt: { not: null }, returnedAt: null } });
  }

  // 이전 계약의 줄을 닫고 같은 카운터로 새 계약의 줄을 연다. 장비는 계속 나가 있어 자산 상태와 이력은 그대로다
  // 두 계약 중 하나라도 검침하는 색은 카운터를 넣어야 한다
  private async carryOver(
    tx: Prisma.TransactionClient,
    old: RentalContractItem,
    item: RentalContractItem,
    date: string,
    counters: CountersDto,
  ) {
    assertCounters(
      {
        monoIncluded: old.monoIncluded ?? item.monoIncluded,
        colorIncluded: old.colorIncluded ?? item.colorIncluded,
      },
      counters,
    );
    const pick = (line: RentalContractItem) => ({
      mono: line.monoIncluded === null ? null : counters.mono,
      color: line.colorIncluded === null ? null : counters.color,
    });
    await this.closeItem(tx, old, date, pick(old));
    await tx.rentalContractItem.update({ where: { id: old.id }, data: { terminatedAt: new Date(date) } });
    await tx.rentalContractItem.update({
      where: { id: item.id },
      data: { dispatchedAt: new Date(date), ...this.startCounters(item, pick(item)) },
    });
  }

  // 나가 있는 줄에 반납일과 카운터를 적는다
  private async closeItem(tx: Prisma.TransactionClient, item: RentalContractItem, date: string, counters: CountersDto) {
    if (item.dispatchedAt && new Date(date) < item.dispatchedAt) {
      throw new BadRequestException('반납일은 출고일보다 빠를 수 없습니다');
    }
    assertCounters(item, counters);
    if (isCounterBelow(counters, { mono: item.monoStart, color: item.colorStart })) {
      throw new BadRequestException('반납 카운터는 출고 카운터보다 작을 수 없습니다');
    }
    await assertNotInvoiced(tx, item.partnerId, monthStart(date.slice(0, 7)));
    const reading = await tx.rentalMeterReading.findFirst({ where: { itemId: item.id }, orderBy: { month: 'desc' } });
    if (reading && new Date(date) < reading.readOn) {
      throw new BadRequestException('반납일은 마지막 검침일보다 빠를 수 없습니다');
    }
    if (reading && isCounterBelow(counters, reading)) {
      throw new BadRequestException('반납 카운터는 마지막 검침 카운터보다 작을 수 없습니다');
    }
    await tx.rentalContractItem.update({
      where: { id: item.id },
      data: { returnedAt: new Date(date), monoEnd: counters.mono, colorEnd: counters.color },
    });
  }

  private async sendOut(
    tx: Prisma.TransactionClient,
    member: AuthMember,
    contract: RentalContract,
    assetId: string,
    reason = '출고',
  ) {
    await this.assetStatus.changeByDocument(tx, member, assetId, {
      from: 'AVAILABLE',
      to: 'RENTED',
      source: { type: 'RENTAL_CONTRACT', id: contract.id },
      reason,
      error: '대기 중인 장비만 출고할 수 있습니다',
    });
  }

  private async takeBack(
    tx: Prisma.TransactionClient,
    member: AuthMember,
    contract: RentalContract,
    item: RentalContractItem,
    date: string,
    counters: CountersDto,
    reason: string,
  ) {
    this.assertOut(item);
    await this.closeItem(tx, item, date, counters);
    await this.assetStatus.changeByDocument(tx, member, item.assetId, {
      from: 'RENTED',
      to: 'INSPECTING',
      source: { type: 'RENTAL_CONTRACT', id: contract.id },
      reason,
      error: '임대중인 장비만 반납할 수 있습니다',
    });
  }

  // 자산을 늘 같은 순서로 잠그도록 자산 id 순으로 돌려준다
  private async findItems(tx: Prisma.TransactionClient, contractId: string, dto: MoveItemsDto) {
    const rows = await tx.rentalContractItem.findMany({
      where: { contractId, id: { in: dto.items.map((item) => item.itemId) } },
      orderBy: { assetId: 'asc' },
    });
    if (rows.length !== dto.items.length) throw new NotFoundException('계약에 없는 장비입니다');
    const counters = new Map(dto.items.map((item) => [item.itemId, item]));
    return rows.map((item) => ({ item, counters: counters.get(item.id) as CountersDto }));
  }

  private async findItem(tx: Prisma.TransactionClient, contractId: string, id: string): Promise<RentalContractItem> {
    const item = await tx.rentalContractItem.findFirst({ where: { id, contractId } });
    if (!item) throw new NotFoundException('계약에 없는 장비입니다');
    return item;
  }

  private startCounters(item: RentalContractItem, counters: CountersDto) {
    assertCounters(item, counters);
    return { monoStart: counters.mono, colorStart: counters.color };
  }

  private assertOut(item: RentalContractItem) {
    if (!item.dispatchedAt || item.returnedAt) throw new BadRequestException('지금 나가 있는 장비가 아닙니다');
  }

  private assertNotFuture(date: string) {
    if (date > todayInKorea()) throw new BadRequestException('앞으로의 날짜로는 처리할 수 없습니다');
  }
}
