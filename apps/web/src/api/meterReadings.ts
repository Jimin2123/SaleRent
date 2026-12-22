// 월 검침 API 응답 타입과 입력 확인

import { COUNTERS, parseAmount, today, type ContractAsset } from '@/api/rentalContracts';

export type CounterColor = (typeof COUNTERS)[number]['color'];

// readOn은 YYYY-MM-DDT00:00:00.000Z (날짜만 의미 있음)
interface CounterPoint {
  readOn: string | null;
  mono: number | null;
  color: number | null;
}

// 그 달에 검침할 장비 한 대
export interface MeterReadingLine {
  itemId: string;
  contract: { id: string; contractNo: string };
  partner: { id: string; name: string };
  site: { id: string; name: string } | null;
  asset: Pick<ContractAsset, 'id' | 'assetNo' | 'serialNo'> & { product: { id: string; name: string } };
  hasMono: boolean;
  hasColor: boolean;
  // 앞 검침(없으면 출고)과 뒤 검침(없으면 반납, 그것도 없으면 모두 null)
  previous: CounterPoint;
  next: CounterPoint;
  // 그 달의 검침. 아직 안 했으면 null
  reading: { id: string; readOn: string; mono: number | null; color: number | null } | null;
}

// GET /meter-readings
export interface MeterReadingList {
  items: MeterReadingLine[];
  total: number;
  page: number;
  size: number;
  // 검침 여부로 거르기 전의 장비 수와 그중 검침한 장비 수
  targetCount: number;
  readCount: number;
}

// 고친 칸만 담는다. 키는 칸 이름
export type CounterDrafts = Record<string, string>;

export function lineCounters(line: MeterReadingLine) {
  return COUNTERS.filter(({ color }) => (color === 'mono' ? line.hasMono : line.hasColor));
}

export function counterName(itemId: string, color: CounterColor) {
  return `${color}-${itemId}`;
}

// 칸에 보이는 값. 고치지 않았으면 저장된 값
export function counterText(line: MeterReadingLine, color: CounterColor, drafts: CounterDrafts) {
  return drafts[counterName(line.itemId, color)] ?? String(line.reading?.[color] ?? '');
}

// 저장된 값과 다르게 고친 장비인지. 쉼표만 다르면 같은 값이다
export function isChanged(line: MeterReadingLine, drafts: CounterDrafts) {
  return lineCounters(line).some(
    ({ color }) => parseAmount(counterText(line, color, drafts)) !== (line.reading?.[color] ?? null),
  );
}

// 이번 달 사용 매수. 아직 안 넣었거나 잘못 넣었으면 null
export function usage(line: MeterReadingLine, color: CounterColor, drafts: CounterDrafts) {
  const value = parseAmount(counterText(line, color, drafts));
  const used = value === null ? NaN : value - (line.previous[color] ?? 0);
  return used >= 0 ? used : null;
}

// 검침일의 처음 값. 이번 달이면 오늘, 지난달이면 그 달 말일
export function defaultReadOn(month: string) {
  const [year, monthNo] = month.split('-').map(Number);
  const lastDay = new Date(Date.UTC(year, monthNo, 0)).toISOString().slice(0, 10);
  return lastDay < today() ? lastDay : today();
}

// 앞뒤로 옮긴 달 (YYYY-MM)
export function shiftMonth(month: string, count: number) {
  const [year, monthNo] = month.split('-').map(Number);
  return new Date(Date.UTC(year, monthNo - 1 + count, 1)).toISOString().slice(0, 7);
}

// 저장할 장비들의 오류를 칸 이름별로 모은다 (API와 같은 규칙). 검침일 오류는 readOn
export function validateReadings(lines: MeterReadingLine[], drafts: CounterDrafts, month: string, readOn: string) {
  const errors: Record<string, string> = {};
  if (!readOn) errors.readOn = '검침일을 입력하세요';
  else if (readOn > today()) errors.readOn = '앞으로의 날짜는 넣을 수 없어요';
  else if (readOn < `${month}-01`) errors.readOn = '그 달 1일보다 빠를 수 없어요';

  for (const line of lines) {
    const { previous, next } = line;
    if (!errors.readOn && previous.readOn && readOn < previous.readOn.slice(0, 10)) {
      errors.readOn = `${line.asset.assetNo}의 지난 검침일이나 출고일(${previous.readOn.slice(0, 10)})보다 빠를 수 없어요`;
    }
    if (!errors.readOn && next.readOn && readOn > next.readOn.slice(0, 10)) {
      errors.readOn = `${line.asset.assetNo}의 다음 검침일이나 반납일(${next.readOn.slice(0, 10)})보다 늦을 수 없어요`;
    }
    for (const { color } of lineCounters(line)) {
      const name = counterName(line.itemId, color);
      const value = parseAmount(counterText(line, color, drafts));
      const min = previous[color] ?? 0;
      const max = next[color];
      if (value === null) errors[name] = '카운터를 입력하세요';
      else if (Number.isNaN(value)) errors[name] = '0 이상 정수로 입력하세요 (9자리까지)';
      else if (value < min) errors[name] = `지난 카운터(${min.toLocaleString('ko-KR')})보다 작을 수 없어요`;
      else if (max !== null && value > max) {
        errors[name] = `다음 카운터(${max.toLocaleString('ko-KR')})보다 클 수 없어요`;
      }
    }
  }
  return errors;
}
