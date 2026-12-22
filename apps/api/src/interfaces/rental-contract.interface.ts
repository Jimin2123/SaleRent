import type { RentalContract, RentalContractItem } from '../generated/prisma/client.js';
import type { AssetStatus } from '../generated/prisma/enums.js';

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

export type RentalContractDetail = RentalContract & {
  partner: { id: string; name: string };
  items: (RentalContractItem & {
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
