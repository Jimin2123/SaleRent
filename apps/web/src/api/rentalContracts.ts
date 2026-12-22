// 렌탈 계약 API 응답 타입과 화면에 쓰는 이름표

import type { Asset, AssetStatus } from '@/api/assets';
import type { PartnerDetail, PaymentMethod } from '@/api/partners';

export type RentalContractStatus = 'DRAFT' | 'ACTIVE' | 'ENDED' | 'CANCELED';
// 기본 매수를 넘겼는지 세는 방식
export type AllowanceMethod = 'PER_ASSET' | 'POOLED';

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

// 계약에 담은 장비 한 대. 흑백·컬러 값이 null이면 그 카운터를 검침하지 않는다
export interface RentalContractItem {
  id: string;
  monthlyFee: number;
  monoIncluded: number | null;
  monoUnitFee: number | null;
  colorIncluded: number | null;
  colorUnitFee: number | null;
  asset: ContractAsset & { status: AssetStatus };
  site: { id: string; name: string } | null;
  // 출고·반납한 날(YYYY-MM-DDT00:00:00.000Z)과 그때의 카운터. 아직이면 null
  dispatchedAt: string | null;
  monoStart: number | null;
  colorStart: number | null;
  returnedAt: string | null;
  monoEnd: number | null;
  colorEnd: number | null;
  // 교체로 들어온 장비면 앞 장비의 줄
  replacesId: string | null;
}

// GET /rental-contracts/:id
export interface RentalContractDetail extends RentalContractBase {
  paymentMethod: PaymentMethod | null;
  paymentDay: number | null;
  allowanceMethod: AllowanceMethod;
  deposit: number;
  memo: string | null;
  createdAt: string;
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
  const text = (value: number | null) => (value === null ? '' : String(value));
  return {
    asset: item.asset,
    siteId: item.site?.id ?? '',
    monthlyFee: text(item.monthlyFee),
    monoIncluded: text(item.monoIncluded),
    monoUnitFee: text(item.monoUnitFee),
    colorIncluded: text(item.colorIncluded),
    colorUnitFee: text(item.colorUnitFee),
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

export const COUNTERS = [
  { color: 'mono', label: '흑백', included: 'monoIncluded', start: 'monoStart', end: 'monoEnd' },
  { color: 'color', label: '컬러', included: 'colorIncluded', start: 'colorStart', end: 'colorEnd' },
] as const;

// 출고할 때(start)와 반납할 때(end) 읽은 카운터
export type CounterKind = 'start' | 'end';

// 이 장비에서 검침하는 색만
export function meteredCounters(item: RentalContractItem) {
  return COUNTERS.filter((counter) => item[counter.included] !== null);
}

export function counterFieldName(itemId: string, kind: CounterKind, color: 'mono' | 'color') {
  return `${kind}-${color}-${itemId}`;
}

// 폼에서 이 장비의 카운터를 읽는다. 잘못 넣은 칸은 errors에 칸 이름별로 담는다 (API와 같은 규칙)
export function readCounters(
  form: FormData,
  item: RentalContractItem,
  kind: CounterKind,
  errors: Record<string, string>,
) {
  const values: { mono?: number; color?: number } = {};
  for (const counter of meteredCounters(item)) {
    const name = counterFieldName(item.id, kind, counter.color);
    const value = parseAmount(String(form.get(name) ?? ''));
    const start = item[counter.start] ?? 0;
    if (value === null) errors[name] = '카운터를 입력하세요';
    else if (Number.isNaN(value)) errors[name] = '0 이상 정수로 입력하세요 (9자리까지)';
    else if (kind === 'end' && value < start) {
      errors[name] = `출고 때(${start.toLocaleString('ko-KR')})보다 작을 수 없어요`;
    } else values[counter.color] = value;
  }
  return values;
}

// 출고일·반납일 칸의 오류. 없으면 undefined
// after를 주면 그 장비가 마지막으로 나가거나 돌아온 날보다 빠를 수 없다
export function moveDateError(date: string, after: RentalContractItem[] = []) {
  if (!date) return '날짜를 입력하세요';
  if (date > today()) return '앞으로의 날짜는 넣을 수 없어요';
  if (after.some((item) => item.returnedAt && date < item.returnedAt.slice(0, 10))) return '반납일보다 빠를 수 없어요';
  if (after.some((item) => item.dispatchedAt && date < item.dispatchedAt.slice(0, 10))) {
    return '출고일보다 빠를 수 없어요';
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
