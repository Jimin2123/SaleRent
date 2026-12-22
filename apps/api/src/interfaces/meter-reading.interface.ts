import type { RentalContractItem, RentalMeterReading } from '../generated/prisma/client.js';

export interface Counters {
  mono?: number | null;
  color?: number | null;
}

// 기본 매수가 null인 색은 검침하지 않는다
export type MeteredItem = Pick<RentalContractItem, 'monoIncluded' | 'colorIncluded'>;

// 장비의 마지막 검침. 회수·교체·해지할 때 카운터와 날짜가 이보다 앞설 수 없다
export type LastReading = Pick<RentalMeterReading, 'readOn' | 'mono' | 'color'>;

// 그 달에 검침할 장비 한 대
export interface MeterReadingLine {
  itemId: string;
  contract: { id: string; contractNo: string };
  partner: { id: string; name: string };
  site: { id: string; name: string } | null;
  asset: { id: string; assetNo: string; serialNo: string | null; product: { id: string; name: string } };
  // 검침하는 색
  hasMono: boolean;
  hasColor: boolean;
  // 앞 검침. 없으면 출고할 때의 카운터
  previous: { readOn: Date | null; mono: number | null; color: number | null };
  // 뒤 검침. 없으면 반납할 때의 카운터. 둘 다 없으면 모두 null
  next: { readOn: Date | null; mono: number | null; color: number | null };
  // 그 달의 검침. 아직 안 했으면 null
  reading: Pick<RentalMeterReading, 'id' | 'readOn' | 'mono' | 'color' | 'source'> | null;
}

export interface MeterReadingList {
  items: MeterReadingLine[];
  total: number;
  page: number;
  size: number;
  // 검침 여부로 거르기 전의 장비 수와 그중 검침한 장비 수
  targetCount: number;
  readCount: number;
}
