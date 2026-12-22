import { today } from '@/api/rentalContracts';

// 앞뒤로 옮긴 달 (YYYY-MM)
export function shiftMonth(month: string, count: number) {
  const [year, monthNo] = month.split('-').map(Number);
  return new Date(Date.UTC(year, monthNo - 1 + count, 1)).toISOString().slice(0, 7);
}

export function thisMonth() {
  return today().slice(0, 7);
}

// 주소의 ?month=. 없거나 잘못됐거나 앞으로의 달이면 이번 달
export function monthOf(params: URLSearchParams) {
  const month = params.get('month') ?? '';
  return MONTH_PATTERN.test(month) && month < thisMonth() ? month : thisMonth();
}

// 2026-12 → 2026년 12월
export function monthLabel(month: string) {
  const [year, monthNo] = month.split('-').map(Number);
  return `${year}년 ${monthNo}월`;
}

export function daysInMonth(month: string) {
  const [year, monthNo] = month.split('-').map(Number);
  return new Date(Date.UTC(year, monthNo, 0)).getUTCDate();
}

const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;
