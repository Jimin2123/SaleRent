// 렌탈 계약 API 응답 타입과 화면에 쓰는 이름표

import type { Asset, AssetStatus } from '@/api/assets';
import type { PartnerDetail, PaymentMethod } from '@/api/partners';

export type RentalContractStatus = 'DRAFT' | 'ACTIVE' | 'ENDED' | 'CANCELED';
// 기본 매수를 넘겼는지 세는 방식
export type AllowanceMethod = 'PER_ASSET' | 'POOLED';
// 달 중간에 시작하거나 끝난 장비를 계산하는 방식
export type ProrationMethod = 'DAILY' | 'FULL_MONTH';

interface RentalContractBase {
  id: string;
  contractNo: string;
  status: RentalContractStatus;
  // YYYY-MM-DDT00:00:00.000Z (날짜만 의미 있음)
  startDate: string;
  endDate: string;
  partner: { id: string; name: string };
}

// GET /rental-contracts
export interface RentalContractList {
  items: (RentalContractBase & { itemCount: number; monthlyFeeTotal: number })[];
  total: number;
  page: number;
  size: number;
}

// 한 달에 적용하는 요금. 흑백·컬러 값이 null이면 그 카운터를 검침하지 않는다
export interface RentalFee {
  monthlyFee: number;
  monoIncluded: number | null;
  monoUnitFee: number | null;
  colorIncluded: number | null;
  colorUnitFee: number | null;
}

// 장비의 마지막 검침. 검침하지 않는 색은 null
interface LastReading {
  readOn: string;
  mono: number | null;
  color: number | null;
}

// 계약에 담은 장비 한 대. 요금 칸은 이번 달에 적용되는 요금
export interface RentalContractItem extends RentalFee {
  id: string;
  // 적용 월(그 달 1일) 순서의 모든 요금. 처음 정한 요금은 effectiveMonth가 null
  fees: (RentalFee & { effectiveMonth: string | null })[];
  asset: ContractAsset & { status: AssetStatus };
  site: { id: string; name: string } | null;
  // 출고·반납한 날(YYYY-MM-DDT00:00:00.000Z)과 그때의 카운터. 아직이면 null
  dispatchedAt: string | null;
  monoStart: number | null;
  colorStart: number | null;
  returnedAt: string | null;
  monoEnd: number | null;
  colorEnd: number | null;
  // 계약에서 빠진 날 (해지하거나 재계약으로 넘김)
  terminatedAt: string | null;
  // 검침한 적이 없으면 null
  lastReading: LastReading | null;
  // 재계약에서 아직 출고하지 않았고 이전 계약에서 나가 있는 장비면 그 출고 기록. 출고하면 반납 없이 넘어온다
  carryOver: {
    dispatchedAt: string;
    monoStart: number | null;
    colorStart: number | null;
    lastReading: LastReading | null;
  } | null;
  // 이전 계약에서 넘어온 장비, 새 계약으로 넘긴 장비
  carriedIn: boolean;
  carriedOut: boolean;
  // 교체로 들어온 장비면 앞 장비의 줄
  replacesId: string | null;
}

// GET /rental-contracts/:id
export interface RentalContractDetail extends RentalContractBase {
  paymentMethod: PaymentMethod | null;
  paymentDay: number | null;
  allowanceMethod: AllowanceMethod;
  prorationMethod: ProrationMethod;
  // 정기점검 주기(개월). null이면 점검하지 않는다
  inspectionMonths: number | null;
  // 점검할 날(1~31). 정하지 않았으면 null
  inspectionDay: number | null;
  deposit: number;
  memo: string | null;
  createdAt: string;
  endedAt: string | null;
  endReason: string | null;
  // 재계약이면 이전 계약, 재계약한 계약이면 새 계약
  renewedFrom: { id: string; contractNo: string } | null;
  renewedTo: { id: string; contractNo: string } | null;
  items: RentalContractItem[];
}

// POST /rental-contracts, PATCH /rental-contracts/:id 요청 본문
export type RentalContractInput = Record<string, unknown>;

export type ContractAsset = Pick<Asset, 'id' | 'assetNo' | 'serialNo' | 'product'>;

// 거래처를 고를 때 결제 조건 기본값도 함께 쓴다
export type ContractPartner = Pick<PartnerDetail, 'id' | 'name' | 'defaultPaymentMethod' | 'defaultPaymentDay'>;

export const RENTAL_CONTRACT_STATUS_LABEL: Record<RentalContractStatus, string> = {
  DRAFT: '작성 중',
  ACTIVE: '진행 중',
  ENDED: '종료',
  CANCELED: '취소',
};

export const ALLOWANCE_METHOD_LABEL: Record<AllowanceMethod, string> = {
  PER_ASSET: '장비별',
  POOLED: '계약 합산',
};

export const PRORATION_METHOD_LABEL: Record<ProrationMethod, string> = {
  DAILY: '날짜로 나누기',
  FULL_MONTH: '한 달 치 받기',
};

// 결제일이 청구하는 달의 날짜인지 다음 달의 날짜인지
export type PaymentDueMonth = 'SAME_MONTH' | 'NEXT_MONTH';

export const PAYMENT_DUE_MONTH_LABEL: Record<PaymentDueMonth, string> = {
  SAME_MONTH: '청구하는 달',
  NEXT_MONTH: '다음 달',
};

// GET /company/billing-settings
export interface BillingSettings {
  // 새 계약에 처음 채우는 값
  prorationMethod: ProrationMethod;
  // 청구서를 확정할 때 결제 기한을 정하는 기준
  paymentDueMonth: PaymentDueMonth;
  // 판매 단가에 부가세가 들어 있는지
  saleVatIncluded: boolean;
}

// 달마다 정해 둔 날 (결제일, 점검일)
export const MONTH_DAY_PATTERN = /^([1-9]|[12]\d|3[01])$/;
export const MONTH_DAY_ERROR = '1~31 사이로 입력하세요';

// 오늘 (YYYY-MM-DD)
export function today() {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
}

// 만기가 지났는데 아직 진행 중인 계약. 자동으로 종료하지 않아서 화면에 표시한다
export function isExpired(contract: Pick<RentalContractBase, 'status' | 'endDate'>) {
  return contract.status === 'ACTIVE' && contract.endDate.slice(0, 10) < today();
}

// 시작일부터 개월 수만큼 빌려줄 때의 만기일 (예: 2027-01-01부터 36개월이면 2029-12-31)
// 마지막 달에 같은 날짜가 없으면 그 달 말일 (예: 1월 31일부터 1개월이면 2월 말일)
export function endDateAfter(startDate: string, months: number) {
  const [year, month, day] = startDate.split('-').map(Number);
  const lastDay = new Date(Date.UTC(year, month + months, 0)).getUTCDate();
  const end = new Date(Date.UTC(year, month - 1 + months, day > lastDay ? lastDay : day - 1));
  return end.toISOString().slice(0, 10);
}

// 시작일과 만기일(YYYY-MM-DD)이 몇 개월인지. 딱 떨어지지 않으면 null
export function contractMonths(startDate: string, endDate: string) {
  const [startYear, startMonth] = startDate.split('-').map(Number);
  const [endYear, endMonth] = endDate.split('-').map(Number);
  const months = (endYear - startYear) * 12 + endMonth - startMonth;
  return [months, months + 1].find((n) => n > 0 && endDateAfter(startDate, n) === endDate) ?? null;
}

// 지금 만기일에서 개월 수만큼 연장한 만기일. 시작일부터 세어 31일에 시작한 계약도 날짜가 밀리지 않는다
export function extendedEndDate(startDate: string, endDate: string, months: number) {
  const current = contractMonths(startDate, endDate);
  return current ? endDateAfter(startDate, current + months) : endDateAfter(nextDay(endDate), months);
}

function nextDay(date: string) {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + 1)).toISOString().slice(0, 10);
}

// 폼에 넣는 개월 수 (1~999)
export const MONTHS_PATTERN = /^[1-9]\d{0,2}$/;

// 이번 달부터 count개월 (YYYY-MM)
export function monthsFromNow(count: number) {
  const [year, month] = today().split('-').map(Number);
  return Array.from({ length: count }, (_, i) => new Date(Date.UTC(year, month - 1 + i, 1)).toISOString().slice(0, 7));
}

// 그 달(YYYY-MM)에 적용되는 요금
export function feeAt(item: RentalContractItem, month: string): RentalFee {
  return item.fees.findLast((fee) => !fee.effectiveMonth || fee.effectiveMonth.slice(0, 7) <= month) ?? item;
}

// 입력 중인 장비의 숫자 칸
export const ITEM_NUMBER_FIELDS = [
  'monthlyFee',
  'monoIncluded',
  'monoUnitFee',
  'colorIncluded',
  'colorUnitFee',
] as const;
export type ItemNumberField = (typeof ITEM_NUMBER_FIELDS)[number];

// 폼에서 입력 중인 장비 한 대. 같은 장비는 한 번만 담으므로 자산 id로 구분한다
export type ItemDraft = { asset: ContractAsset; siteId: string } & Record<ItemNumberField, string>;

// 칸의 name. 폼 오류를 칸별로 찾을 때 쓴다
export function itemFieldName(assetId: string, field: ItemNumberField) {
  return `${field}-${assetId}`;
}

export function emptyItem(asset: ContractAsset): ItemDraft {
  return { asset, siteId: '', monthlyFee: '', monoIncluded: '', monoUnitFee: '', colorIncluded: '', colorUnitFee: '' };
}

export function toItemDraft(item: RentalContractItem): ItemDraft {
  return { asset: item.asset, siteId: item.site?.id ?? '', ...toFeeDraft(item) };
}

export function toFeeDraft(fee: RentalFee): Record<ItemNumberField, string> {
  const text = (value: number | null) => (value === null ? '' : String(value));
  return {
    monthlyFee: text(fee.monthlyFee),
    monoIncluded: text(fee.monoIncluded),
    monoUnitFee: text(fee.monoUnitFee),
    colorIncluded: text(fee.colorIncluded),
    colorUnitFee: text(fee.colorUnitFee),
  };
}

// 재계약 폼의 처음 값. 기간은 이전 계약이 끝난 다음 날부터 같은 개월 수로, 장비는 지금 쓰는 것만 담는다
// 이미 종료한 계약이면 마지막에 쓰던 장비를 담는다
export function renewalDraft(contract: RentalContractDetail): RentalContractDetail {
  const startDate = nextDay(contract.endDate.slice(0, 10));
  const months = contractMonths(contract.startDate.slice(0, 10), contract.endDate.slice(0, 10));
  const items =
    contract.status === 'ENDED'
      ? contract.items.filter((item) => !contract.items.some((other) => other.replacesId === item.id))
      : openItems(contract.items);
  return {
    ...contract,
    startDate,
    endDate: months ? endDateAfter(startDate, months) : '',
    renewedFrom: { id: contract.id, contractNo: contract.contractNo },
    items: items.filter((item) => item.asset.status !== 'SOLD' && item.asset.status !== 'DISPOSED'),
  };
}

// 쉼표를 뺀 0 이상 정수. 빈 칸은 null, 숫자가 아니면 NaN
export function parseAmount(value: string) {
  const digits = value.replace(/,/g, '').trim();
  if (!digits) return null;
  return /^\d{1,9}$/.test(digits) ? Number(digits) : NaN;
}

// 지금 거래처에 나가 있는 장비
export function isOut(item: RentalContractItem) {
  return item.dispatchedAt !== null && item.returnedAt === null;
}

// 임대료를 받는 장비. 반납하거나 해지한 장비는 뺀다 (목록의 장비 수·합계와 같은 기준)
export function isBilled(item: RentalContractItem) {
  return !item.returnedAt && !item.terminatedAt;
}

// 계약에 남아 있는 장비. 반납하고 대신할 장비를 기다리는 줄도 들어간다
export function openItems(items: RentalContractItem[]) {
  return items.filter((item) => !item.terminatedAt && !items.some((other) => other.replacesId === item.id));
}

// 출고·반납 칸에 필요한 값만. 계약의 장비 줄과 AS의 고장 난 장비가 함께 쓴다
export type MoveItem = Pick<
  RentalContractItem,
  | 'id'
  | 'monoIncluded'
  | 'colorIncluded'
  | 'dispatchedAt'
  | 'monoStart'
  | 'colorStart'
  | 'returnedAt'
  | 'monoEnd'
  | 'colorEnd'
> &
  Partial<Pick<RentalContractItem, 'lastReading' | 'carryOver'>>;

export const COUNTERS = [
  { color: 'mono', label: '흑백', included: 'monoIncluded', start: 'monoStart', end: 'monoEnd' },
  { color: 'color', label: '컬러', included: 'colorIncluded', start: 'colorStart', end: 'colorEnd' },
] as const;

// 출고할 때(start)와 반납할 때(end) 읽은 카운터
export type CounterKind = 'start' | 'end';

// 이 장비에서 검침하는 색만. 이전 계약에서 넘어올 장비면 그 계약에서 검침하던 색도 넣는다
export function meteredCounters(item: MoveItem) {
  return COUNTERS.filter((counter) => item[counter.included] !== null || item.carryOver?.[counter.start] != null);
}

// 새로 읽은 카운터가 이보다 작을 수 없는 값. 지난 검침, 없으면 출고 카운터. 처음 나가는 장비면 null
export function previousCounter(item: MoveItem, kind: CounterKind, { color, start }: (typeof COUNTERS)[number]) {
  const line = kind === 'end' ? item : item.carryOver;
  const read = line?.lastReading?.[color];
  if (read != null) return { label: '지난 검침', value: read };
  const dispatched = line?.[start];
  return dispatched != null ? { label: '출고 때', value: dispatched } : null;
}

export function counterFieldName(itemId: string, kind: CounterKind, color: 'mono' | 'color') {
  return `${kind}-${color}-${itemId}`;
}

// 폼에서 이 장비의 카운터를 읽는다. 잘못 넣은 칸은 errors에 칸 이름별로 담는다 (API와 같은 규칙)
export function readCounters(form: FormData, item: MoveItem, kind: CounterKind, errors: Record<string, string>) {
  const values: { mono?: number; color?: number } = {};
  for (const counter of meteredCounters(item)) {
    const name = counterFieldName(item.id, kind, counter.color);
    const value = parseAmount(String(form.get(name) ?? ''));
    const previous = previousCounter(item, kind, counter);
    if (value === null) errors[name] = '카운터를 입력하세요';
    else if (Number.isNaN(value)) errors[name] = '0 이상 정수로 입력하세요 (9자리까지)';
    else if (previous !== null && value < previous.value) {
      errors[name] = `${previous.label}(${previous.value.toLocaleString('ko-KR')})보다 작을 수 없어요`;
    } else values[counter.color] = value;
  }
  return values;
}

// 출고일·반납일 칸의 오류. 없으면 undefined
// after를 주면 그 장비가 마지막으로 나가거나 돌아오거나 검침한 날보다 빠를 수 없다
export function moveDateError(date: string, after: MoveItem[] = []) {
  if (!date) return '날짜를 입력하세요';
  if (date > today()) return '앞으로의 날짜는 넣을 수 없어요';
  if (after.some((item) => item.returnedAt && date < item.returnedAt.slice(0, 10))) return '반납일보다 빠를 수 없어요';
  if (after.some((item) => item.dispatchedAt && date < item.dispatchedAt.slice(0, 10))) {
    return '출고일보다 빠를 수 없어요';
  }
  if (after.some((item) => item.carryOver && date < item.carryOver.dispatchedAt.slice(0, 10))) {
    return '이전 계약의 출고일보다 빠를 수 없어요';
  }
  if (
    after.some(({ lastReading, carryOver }) => {
      const readOn = (lastReading ?? carryOver?.lastReading)?.readOn;
      return readOn && date < readOn.slice(0, 10);
    })
  ) {
    return '마지막 검침일보다 빠를 수 없어요';
  }
}

// 장비 칸의 오류를 칸 이름별로 모은다 (API와 같은 규칙)
export function validateItems(items: ItemDraft[], method: AllowanceMethod) {
  const errors: Record<string, string> = {};
  for (const item of items) {
    for (const field of ITEM_NUMBER_FIELDS) {
      if (Number.isNaN(parseAmount(item[field]))) {
        errors[itemFieldName(item.asset.id, field)] = '0 이상 정수로 입력하세요 (9자리까지)';
      }
    }
    if (parseAmount(item.monthlyFee) === null) {
      errors[itemFieldName(item.asset.id, 'monthlyFee')] = '기본 임대료를 입력하세요';
    }
  }
  for (const [included, unitFee] of [
    ['monoIncluded', 'monoUnitFee'],
    ['colorIncluded', 'colorUnitFee'],
  ] as const) {
    // 합산이면 단가가 하나여야 해서 처음 나온 단가와 비교한다
    const firstFee = items.map((item) => parseAmount(item[unitFee])).find((fee) => fee !== null);
    for (const item of items) {
      const includedValue = parseAmount(item[included]);
      const feeValue = parseAmount(item[unitFee]);
      const feeName = itemFieldName(item.asset.id, unitFee);
      if (includedValue === null && feeValue !== null) {
        errors[itemFieldName(item.asset.id, included)] ??= '초과 단가와 함께 입력하세요';
      } else if (includedValue !== null && feeValue === null) {
        errors[feeName] ??= '기본 매수와 함께 입력하세요';
      } else if (method === 'POOLED' && feeValue !== null && feeValue !== firstFee) {
        errors[feeName] ??= '합산하는 계약은 초과 단가가 모두 같아야 해요';
      }
    }
  }
  return errors;
}

// 합산 계약에서 이번에 바꾼 요금이 나중 달에 이미 정해 둔 요금과 초과 단가가 달라지면 그 달(YYYY-MM). 없으면 undefined
export function feeChangeConflict(
  contract: RentalContractDetail,
  month: string,
  changes: (RentalFee & { itemId: string })[],
) {
  if (contract.allowanceMethod !== 'POOLED') return undefined;
  const items = openItems(contract.items);
  const laterMonths = items
    .flatMap((item) => item.fees.map((fee) => fee.effectiveMonth?.slice(0, 7) ?? ''))
    .filter((later) => later > month)
    .sort();
  return laterMonths.find((later) => {
    const fees = items.map((item) => {
      const change = changes.find((c) => c.itemId === item.id);
      const isOverridden = item.fees.some((fee) => {
        const from = fee.effectiveMonth?.slice(0, 7) ?? '';
        return from > month && from <= later;
      });
      return change && !isOverridden ? change : feeAt(item, later);
    });
    return (['monoUnitFee', 'colorUnitFee'] as const).some(
      (unitFee) => new Set(fees.map((fee) => fee[unitFee]).filter((fee) => fee !== null)).size > 1,
    );
  });
}
