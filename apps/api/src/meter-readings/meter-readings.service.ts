import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';

import type { Prisma, RentalContractItem, RentalMeterReading } from '../generated/prisma/client.js';
import type { AuthMember } from '../interfaces/auth.interface.js';
import type { Counters, MeterReadingList } from '../interfaces/meter-reading.interface.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { assertCounters, isCounterBelow } from '../utils/counter.util.js';
import { todayInKorea } from '../utils/date.util.js';
import { currentMonth, monthStart, nextMonthStart, shiftMonth } from '../utils/rental-fee.util.js';
import { assertNotInvoiced } from '../utils/rental-invoice.util.js';
import { ListMeterReadingsDto } from './dto/list-meter-readings.dto.js';
import { SaveMeterReadingsDto } from './dto/save-meter-readings.dto.js';

// 월 검침. 모든 조회·수정은 companyId로 범위를 좁히고, 다른 회사 장비는 404
@Injectable()
export class MeterReadingsService {
  constructor(private readonly prisma: PrismaService) {}

  // 그 달 말에 나가 있는 장비. 달 중간에 반납한 장비는 반납 카운터가 있어 빼되, 반납 전에 검침했으면 보여 준다
  async list(companyId: string, query: ListMeterReadingsDto): Promise<MeterReadingList> {
    const month = monthStart(query.month);
    const nextMonth = nextMonthStart(query.month);
    const isRead = { readings: { some: { month } } } satisfies Prisma.RentalContractItemWhereInput;
    const contains = { contains: query.q, mode: 'insensitive' as const };
    const targets: Prisma.RentalContractItemWhereInput[] = [
      { companyId, partnerId: query.partnerId, dispatchedAt: { lt: nextMonth } },
      { OR: [{ monoIncluded: { not: null } }, { colorIncluded: { not: null } }] },
      { OR: [{ returnedAt: null }, { returnedAt: { gte: nextMonth } }, isRead] },
    ];
    if (query.q) {
      targets.push({
        OR: [
          { contract: { contractNo: contains } },
          { contract: { partner: { name: contains } } },
          { asset: { OR: [{ assetNo: contains }, { serialNo: contains }] } },
        ],
      });
    }
    const where: Prisma.RentalContractItemWhereInput = {
      AND: targets,
      ...(query.status === 'READ' && isRead),
      ...(query.status === 'UNREAD' && { NOT: isRead }),
    };
    const [rows, total, targetCount, readCount] = await this.prisma.$transaction([
      this.prisma.rentalContractItem.findMany({
        where,
        include: {
          contract: { select: { id: true, contractNo: true, partner: { select: { id: true, name: true } } } },
          site: { select: { id: true, name: true } },
          asset: {
            select: { id: true, assetNo: true, serialNo: true, product: { select: { id: true, name: true } } },
          },
          readings: { orderBy: { month: 'asc' } },
        },
        orderBy: [
          { contract: { partner: { name: 'asc' } } },
          { contract: { contractNo: 'asc' } },
          { sortOrder: 'asc' },
          { createdAt: 'asc' },
        ],
        skip: (query.page - 1) * query.size,
        take: query.size,
      }),
      this.prisma.rentalContractItem.count({ where }),
      this.prisma.rentalContractItem.count({ where: { AND: targets } }),
      this.prisma.rentalContractItem.count({ where: { AND: [...targets, isRead] } }),
    ]);
    const items = rows.map(({ contract: { partner, ...contract }, site, asset, ...item }) => {
      const reading = item.readings.find((r) => r.month.getTime() === month.getTime());
      const previous = this.previousOf(item, month);
      const next = this.nextOf(item, month);
      return {
        itemId: item.id,
        contract,
        partner,
        site,
        asset,
        hasMono: item.monoIncluded !== null,
        hasColor: item.colorIncluded !== null,
        previous: { readOn: previous.readOn, mono: previous.mono, color: previous.color },
        next: { readOn: next.readOn, mono: next.mono, color: next.color },
        reading: reading
          ? {
              id: reading.id,
              readOn: reading.readOn,
              mono: reading.mono,
              color: reading.color,
              source: reading.source,
            }
          : null,
      };
    });
    return { items, total, page: query.page, size: query.size, targetCount, readCount };
  }

  // 한 대라도 잘못되면 아무것도 저장하지 않는다
  async save(member: AuthMember, dto: SaveMeterReadingsDto): Promise<void> {
    if (dto.month > currentMonth()) throw new BadRequestException('앞으로의 달은 검침할 수 없습니다');
    if (dto.readOn > todayInKorea()) throw new BadRequestException('앞으로의 날짜로는 검침할 수 없습니다');
    if (dto.readOn < `${dto.month}-01`) throw new BadRequestException('검침일은 그 달 1일보다 빠를 수 없습니다');
    const month = monthStart(dto.month);
    const readOn = new Date(dto.readOn);
    await this.prisma.$transaction(async (tx) => {
      const ids = dto.items.map((item) => item.itemId);
      await this.lockContracts(tx, member.companyId, ids);
      const rows = await tx.rentalContractItem.findMany({
        where: { id: { in: ids }, companyId: member.companyId },
        include: { readings: { orderBy: { month: 'asc' } }, asset: { select: { assetNo: true } } },
      });
      if (rows.length !== ids.length) throw new NotFoundException('장비를 찾을 수 없습니다');
      const byId = new Map(rows.map((row) => [row.id, row]));
      for (const { itemId, mono, color } of dto.items) {
        const item = byId.get(itemId)!;
        await this.assertEditable(tx, item.partnerId, month);
        this.assertTarget(item, dto.month);
        assertCounters(item, { mono, color });
        this.assertInOrder(item, month, readOn, { mono, color });
        const data = { readOn, mono, color, source: 'MANUAL' as const, actorMemberId: member.memberId };
        await tx.rentalMeterReading.upsert({
          where: { itemId_month: { itemId, month } },
          create: { ...data, itemId, month, companyId: member.companyId },
          update: data,
        });
      }
    });
  }

  async remove(companyId: string, id: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const reading = await tx.rentalMeterReading.findFirst({ where: { id, companyId }, include: { item: true } });
      if (!reading) throw new NotFoundException('검침을 찾을 수 없습니다');
      await this.lockContracts(tx, companyId, [reading.itemId]);
      await this.assertEditable(tx, reading.item.partnerId, reading.month);
      await tx.rentalMeterReading.deleteMany({ where: { id } });
    });
  }

  // 이 달 검침은 이 달의 끝이자 다음 달의 시작이라, 둘 중 하나라도 청구를 확정했으면 바꿀 수 없다
  private async assertEditable(tx: Prisma.TransactionClient, partnerId: string, month: Date) {
    await assertNotInvoiced(tx, partnerId, month, shiftMonth(month, 1));
  }

  // 검침과 반납·청구 확정이 겹쳐 카운터 순서가 어긋나지 않게 계약을 잠근다
  // 출고가 새 계약 → 이전 계약 순으로 잠그므로 여기서도 나중 계약번호부터 잠근다
  private async lockContracts(tx: Prisma.TransactionClient, companyId: string, itemIds: string[]) {
    await tx.$queryRaw`
      SELECT id FROM rental_contracts
      WHERE company_id = ${companyId}::uuid
        AND id IN (SELECT contract_id FROM rental_contract_items WHERE id = ANY(${itemIds}::uuid[]))
      ORDER BY contract_no DESC
      FOR UPDATE`;
  }

  // 목록에 나오는 장비만 검침한다
  private assertTarget(item: RentalContractItem & { readings: RentalMeterReading[] }, month: string) {
    const nextMonth = nextMonthStart(month);
    if (!item.dispatchedAt || item.dispatchedAt >= nextMonth) {
      throw new BadRequestException('그 달에 나가 있지 않은 장비입니다');
    }
    const isRead = item.readings.some((reading) => reading.month.getTime() === monthStart(month).getTime());
    if (item.returnedAt && item.returnedAt < nextMonth && !isRead) {
      throw new BadRequestException('그 달에 반납한 장비는 반납 카운터로 계산하므로 검침하지 않습니다');
    }
  }

  // 날짜와 카운터는 앞 검침(없으면 출고)과 뒤 검침(없으면 반납) 사이여야 한다
  private assertInOrder(
    item: RentalContractItem & { readings: RentalMeterReading[]; asset: { assetNo: string } },
    month: Date,
    readOn: Date,
    counters: Counters,
  ) {
    const previous = this.previousOf(item, month);
    const next = this.nextOf(item, month);
    const { assetNo } = item.asset;
    if (previous.readOn && readOn < previous.readOn) {
      throw new BadRequestException(`${assetNo}: 검침일이 앞 검침일이나 출고일보다 빠릅니다`);
    }
    if (isCounterBelow(counters, previous)) {
      throw new BadRequestException(`${assetNo}: 카운터가 지난 카운터보다 작습니다`);
    }
    if (!next.readOn) return;
    if (readOn > next.readOn) {
      throw new BadRequestException(`${assetNo}: 검침일이 다음 검침일이나 반납일보다 늦습니다`);
    }
    if (isCounterBelow(next, counters)) {
      throw new BadRequestException(`${assetNo}: 카운터가 다음 검침이나 반납 카운터보다 큽니다`);
    }
  }

  // 앞 검침. 없으면 출고 (readings는 달 순서)
  private previousOf(item: RentalContractItem & { readings: RentalMeterReading[] }, month: Date) {
    return (
      item.readings.findLast((reading) => reading.month < month) ?? {
        readOn: item.dispatchedAt,
        mono: item.monoStart,
        color: item.colorStart,
      }
    );
  }

  // 뒤 검침. 없으면 반납
  private nextOf(item: RentalContractItem & { readings: RentalMeterReading[] }, month: Date) {
    return (
      item.readings.find((reading) => reading.month > month) ?? {
        readOn: item.returnedAt,
        mono: item.monoEnd,
        color: item.colorEnd,
      }
    );
  }
}
