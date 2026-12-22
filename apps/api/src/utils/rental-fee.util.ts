import type { RentalFee, RentalFeeChange } from '../interfaces/rental-contract.interface.js';
import { todayInKorea } from './date.util.js';

// YYYY-MM을 적용 월 칸(@db.Date, 그 달 1일)에 넣을 Date로
export function monthStart(month: string): Date {
  return new Date(`${month}-01T00:00:00Z`);
}

// 다음 달 1일. 그 달에 들어가는 날짜는 이 날보다 앞이다
export function nextMonthStart(month: string): Date {
  return shiftMonth(monthStart(month), 1);
}

// 달의 1일을 앞뒤로 count달 옮긴다
export function shiftMonth(month: Date, count: number): Date {
  return new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + count, 1));
}

// 한국 시간으로 이번 달 (YYYY-MM)
export function currentMonth(): string {
  return todayInKorea().slice(0, 7);
}

// 요금 칸만 뽑는다
export function toFee({ monthlyFee, monoIncluded, monoUnitFee, colorIncluded, colorUnitFee }: RentalFee): RentalFee {
  return { monthlyFee, monoIncluded, monoUnitFee, colorIncluded, colorUnitFee };
}

// 그 달에 적용되는 요금. 그때까지의 마지막 변경이고, 없으면 처음 정한 요금
export function feeAt(item: RentalFee & { feeChanges: RentalFeeChange[] }, month: Date): RentalFee {
  const applied = item.feeChanges.filter((change) => change.effectiveMonth <= month);
  const last = applied.sort((a, b) => a.effectiveMonth.getTime() - b.effectiveMonth.getTime()).at(-1);
  return toFee(last ?? item);
}
