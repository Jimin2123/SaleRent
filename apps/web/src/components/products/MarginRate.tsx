import { marginRate } from '@/api/sales';

interface MarginRateProps {
  salePrice: number | null;
  purchasePrice: number | null;
  // 회사 설정을 불러오는 중이면 undefined
  vatIncluded: boolean | undefined;
}

// 판매가 곁에 작게 보여 주는 마진율. 계산할 수 없으면 아무것도 그리지 않고, 밑지면 빨갛게 보여 준다
function MarginRate({ salePrice, purchasePrice, vatIncluded }: MarginRateProps) {
  const rate = vatIncluded === undefined ? null : marginRate(salePrice, purchasePrice, vatIncluded);
  if (rate === null) return null;
  return <span className={`text-xs ${rate < 0 ? 'text-red-500' : 'text-slate-500'}`}>마진율 {rate}%</span>;
}

export default MarginRate;
