import { ConflictException } from '@nestjs/common';

import type { Prisma } from '../generated/prisma/client.js';
import type { PaymentDueMonth } from '../generated/prisma/enums.js';
import type {
  BillableItem,
  CalculatedInvoice,
  InvoiceLine,
  InvoiceSegment,
  InvoiceUsage,
  MissingReading,
  RentalInvoiceContract,
} from '../interfaces/rental-invoice.interface.js';
import { feeAt, monthStart, nextMonthStart, shiftMonth } from './rental-fee.util.js';

const DAY = 24 * 60 * 60 * 1000;

// 거래처의 그 달 청구 금액. items는 그 달에 하루라도 나가 있던 장비 줄
// 원 단위 미만과 한 장 미만은 버린다
export function calculateInvoice(month: string, items: BillableItem[]): CalculatedInvoice {
  const missing = items.flatMap((item) => missingReadings(item, month));
  const contracts = groupBy(items, (item) => item.contractId)
    .map((lines) => calculateContract(month, lines, items))
    .sort((a, b) => a.contractNo.localeCompare(b.contractNo));
  const supplyAmount = sum(contracts.map((contract) => contract.amount));
  const vatAmount = Math.floor(supplyAmount / 10);
  return { contracts, missing, supplyAmount, vatAmount, totalAmount: supplyAmount + vatAmount };
}

// 결제 기한. 계약마다 결제일이 다르면 가장 빠른 날, 결제일이 없거나 그 달 말일보다 크면 말일
export function invoiceDueDate(
  month: string,
  contracts: Pick<RentalInvoiceContract, 'paymentDay'>[],
  dueMonth: PaymentDueMonth,
): Date {
  const start = shiftMonth(monthStart(month), dueMonth === 'NEXT_MONTH' ? 1 : 0);
  const lastDay = (shiftMonth(start, 1).getTime() - start.getTime()) / DAY;
  const day = Math.min(lastDay, ...contracts.map((contract) => contract.paymentDay ?? lastDay));
  return new Date(start.getTime() + (day - 1) * DAY);
}

// 판매나 AS처럼 하루에 생긴 받을 돈의 결제 기한. 거래처 결제일이 그날보다 앞이면 그날까지로 한다
export function documentDueDate(date: string, paymentDay: number | null, dueMonth: PaymentDueMonth): Date {
  const dueDate = invoiceDueDate(date.slice(0, 7), [{ paymentDay }], dueMonth);
  const day = new Date(date);
  return dueDate < day ? day : dueDate;
}

// 확정한 청구서의 근거를 바꾸지 못하게 한다. from월부터(until이 있으면 그 달까지) 확정한 청구서가 있으면 409
// 계약 행을 잠근 뒤에 불러야 확정과 겹쳐도 안전하다
export async function assertNotInvoiced(tx: Prisma.TransactionClient, partnerId: string, from: Date, until?: Date) {
  const invoice = await tx.rentalInvoice.findFirst({
    where: { partnerId, month: { gte: shiftMonth(from, 0), lte: until } },
    orderBy: { month: 'asc' },
  });
  if (invoice) {
    const month = invoice.month.toISOString().slice(0, 7);
    throw new ConflictException(`${month} 청구를 확정해서 바꿀 수 없습니다. 확정을 먼저 취소하세요`);
  }
}

function calculateContract(month: string, items: BillableItem[], all: BillableItem[]): RentalInvoiceContract {
  const { id, contractNo, allowanceMethod, prorationMethod, paymentMethod, paymentDay } = items[0].contract;
  const slots = toSlots(items);
  const isPooled = allowanceMethod === 'POOLED';
  const lines = slots.map((slot) => calculateLine(month, slot, all, isPooled));
  const pooled = isPooled ? { mono: pool(lines, 'mono'), color: pool(lines, 'color') } : null;
  const excess = pooled ? [pooled] : lines;
  const amount =
    sum(lines.map((line) => line.baseAmount)) +
    sum(excess.map(({ mono, color }) => (mono?.amount ?? 0) + (color?.amount ?? 0)));
  return { id, contractNo, allowanceMethod, prorationMethod, paymentMethod, paymentDay, lines, pooled, amount };
}

// 교체한 장비는 앞 장비와 한 자리로 묶는다. 자리마다 나간 순서대로
function toSlots(items: BillableItem[]): BillableItem[][] {
  const next = new Map(items.map((item) => [item.replacesId, item]));
  const ids = new Set(items.map((item) => item.id));
  return items
    .filter((item) => !item.replacesId || !ids.has(item.replacesId))
    .sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt.getTime() - b.createdAt.getTime())
    .map((first) => {
      const slot = [first];
      for (let item = next.get(first.id); item; item = next.get(item.id)) slot.push(item);
      return slot;
    });
}

// 요금은 마지막 장비의 그 달 요금 하나로 계산한다
function calculateLine(month: string, slot: BillableItem[], all: BillableItem[], isPooled: boolean): InvoiceLine {
  const last = slot[slot.length - 1];
  const daysInMonth = (nextMonthStart(month).getTime() - monthStart(month).getTime()) / DAY;
  // 재계약으로 이어 쓴 달은 두 계약이 한 달 치를 두 번 받지 않도록 늘 날짜로 나눈다
  const isCarried = slot.some((item) => all.some((other) => isCarryOver(item, other) || isCarryOver(other, item)));
  const isDaily = last.contract.prorationMethod === 'DAILY' || isCarried;
  const days = isDaily ? countDays(month, slot, all) : daysInMonth;
  const fee = feeAt(last, monthStart(month));
  const share = (value: number) => Math.floor((value * days) / daysInMonth);
  const segments = slot.map((item) => toSegment(item, month));

  const usageOf = (color: 'mono' | 'color', included: number | null, unitFee: number | null) => {
    if (included === null || unitFee === null) return null;
    const counts = segments.map((segment) => segment[color]);
    const used = counts.some((count) => count?.start == null || count.end == null)
      ? null
      : sum(counts.map((count) => count!.end! - count!.start!));
    return toUsage(share(included), used, unitFee, isPooled);
  };

  return {
    itemId: last.id,
    assetNo: last.asset.assetNo,
    productName: last.asset.product.name,
    siteName: last.site?.name ?? null,
    monthlyFee: fee.monthlyFee,
    days,
    baseAmount: share(fee.monthlyFee),
    mono: usageOf('mono', fee.monoIncluded, fee.monoUnitFee),
    color: usageOf('color', fee.colorIncluded, fee.colorUnitFee),
    segments,
  };
}

function toUsage(included: number, used: number | null, unitFee: number, isPooled = false): InvoiceUsage {
  const excess = isPooled ? 0 : Math.max(0, (used ?? 0) - included);
  return { included, used, excess, unitFee, amount: excess * unitFee };
}

// 합산 계약은 지금 쓰는 장비들의 초과 단가가 모두 같다. 이미 반납한 장비의 단가는 옛 단가일 수 있어 마지막에 본다
function pool(lines: InvoiceLine[], color: 'mono' | 'color'): InvoiceUsage | null {
  const metered = lines.flatMap((line) => (line[color] ? [{ ...line[color], to: line.segments.at(-1)!.to }] : []));
  if (metered.length === 0) return null;
  const { unitFee } = metered.reduce((latest, usage) => (usage.to > latest.to ? usage : latest));
  const used = metered.some((usage) => usage.used === null) ? null : sum(metered.map((usage) => usage.used!));
  return toUsage(sum(metered.map((usage) => usage.included)), used, unitFee);
}

// 나간 날과 돌아온 날을 모두 센다. 같은 날 교체해도 그날은 한 번만 센다
// 재계약으로 넘긴 날은 새 계약에서 센다
function countDays(month: string, slot: BillableItem[], all: BillableItem[]): number {
  const days = new Set<number>();
  for (const item of slot) {
    const { from, to } = period(item, month);
    const isHandedOver = all.some((other) => isCarryOver(item, other));
    const end = isHandedOver ? to.getTime() - DAY : to.getTime();
    for (let day = from.getTime(); day <= end; day += DAY) days.add(day);
  }
  return days.size;
}

// 재계약하면서 반납 없이 넘긴 장비인지
function isCarryOver(old: BillableItem, next: BillableItem): boolean {
  return (
    next.contract.renewedFromId === old.contractId &&
    next.assetId === old.assetId &&
    old.returnedAt !== null &&
    old.terminatedAt?.getTime() === old.returnedAt.getTime() &&
    next.dispatchedAt?.getTime() === old.returnedAt.getTime()
  );
}

// 그 달에 나가 있던 첫날과 마지막 날
function period(item: BillableItem, month: string) {
  const start = monthStart(month);
  const lastDay = new Date(nextMonthStart(month).getTime() - DAY);
  return {
    from: item.dispatchedAt! > start ? item.dispatchedAt! : start,
    to: item.returnedAt && item.returnedAt < lastDay ? item.returnedAt : lastDay,
  };
}

// 시작은 그 달에 나갔으면 출고 카운터, 아니면 지난달 검침. 끝은 그 달에 돌아왔으면 반납 카운터, 아니면 그 달 검침
function counterPoints(item: BillableItem, month: string) {
  const start = monthStart(month);
  const readingOf = (of: Date) => item.readings.find((reading) => reading.month.getTime() === of.getTime());
  return {
    start:
      item.dispatchedAt! >= start ? { mono: item.monoStart, color: item.colorStart } : readingOf(shiftMonth(start, -1)),
    end:
      item.returnedAt && item.returnedAt < nextMonthStart(month)
        ? { mono: item.monoEnd, color: item.colorEnd }
        : readingOf(start),
  };
}

function toSegment(item: BillableItem, month: string): InvoiceSegment {
  const { from, to } = period(item, month);
  const { start, end } = counterPoints(item, month);
  const pick = (color: 'mono' | 'color') => ({ start: start?.[color] ?? null, end: end?.[color] ?? null });
  return {
    assetNo: item.asset.assetNo,
    from: from.toISOString().slice(0, 10),
    to: to.toISOString().slice(0, 10),
    mono: item.monoIncluded === null ? null : pick('mono'),
    color: item.colorIncluded === null ? null : pick('color'),
  };
}

function missingReadings(item: BillableItem, month: string): MissingReading[] {
  if (item.monoIncluded === null && item.colorIncluded === null) return [];
  const { start, end } = counterPoints(item, month);
  const lastMonth = shiftMonth(monthStart(month), -1).toISOString().slice(0, 7);
  return [...(start ? [] : [lastMonth]), ...(end ? [] : [month])].map((missingMonth) => ({
    itemId: item.id,
    assetNo: item.asset.assetNo,
    month: missingMonth,
  }));
}

// 같은 키끼리 묶는다. 처음 나온 순서대로
export function groupBy<T>(items: T[], keyOf: (item: T) => string): T[][] {
  const groups = new Map<string, T[]>();
  for (const item of items) groups.set(keyOf(item), [...(groups.get(keyOf(item)) ?? []), item]);
  return [...groups.values()];
}

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}
