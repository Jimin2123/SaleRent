import type { RentalContract, RentalContractItem } from '../generated/prisma/client.js';
import type { AssetStatus } from '../generated/prisma/enums.js';
import type { LastReading } from './meter-reading.interface.js';

// 목록 한 줄. 장비 수와 기본 임대료 합계를 함께 보여 준다
export type RentalContractListItem = RentalContract & {
  partner: { id: string; name: string };
  itemCount: number;
  monthlyFeeTotal: number;
};

export interface RentalContractList {
  items: RentalContractListItem[];
  total: number;
  page: number;
  size: number;
}

// 한 달에 적용하는 요금
export type RentalFee = Pick<
  RentalContractItem,
  'monthlyFee' | 'monoIncluded' | 'monoUnitFee' | 'colorIncluded' | 'colorUnitFee'
>;
export type RentalFeeChange = RentalFee & { effectiveMonth: Date };

// 장비의 요금 칸은 이번 달에 적용되는 요금이다
export type RentalContractDetail = RentalContract & {
  partner: { id: string; name: string };
  // 재계약이면 이전 계약, 재계약한 계약이면 새 계약
  renewedFrom: { id: string; contractNo: string } | null;
  renewedTo: { id: string; contractNo: string } | null;
  items: (RentalContractItem & {
    // 적용 월 순서의 모든 요금. 처음 정한 요금은 effectiveMonth가 null
    fees: (RentalFee & { effectiveMonth: Date | null })[];
    // 검침한 적이 없으면 null
    lastReading: LastReading | null;
    // 이전 계약에서 지금 나가 있는 장비면 그 출고 카운터와 마지막 검침. 출고하면 반납 없이 이 계약으로 넘어온다
    carryOver:
      | (Pick<RentalContractItem, 'dispatchedAt' | 'monoStart' | 'colorStart'> & { lastReading: LastReading | null })
      | null;
    // 재계약으로 이전 계약에서 넘어온 장비, 새 계약으로 넘긴 장비
    carriedIn: boolean;
    carriedOut: boolean;
    asset: {
      id: string;
      assetNo: string;
      serialNo: string | null;
      status: AssetStatus;
      product: { id: string; name: string; spec: string | null };
    };
    site: { id: string; name: string } | null;
  })[];
};
