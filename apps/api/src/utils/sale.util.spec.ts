import { calculateSaleAmounts } from './sale.util.js';

describe('calculateSaleAmounts', () => {
  it('부가세 별도면 10%를 더하고 원 단위 미만은 버린다', () => {
    expect(calculateSaleAmounts(930000, false)).toEqual({
      supplyAmount: 930000,
      vatAmount: 93000,
      totalAmount: 1023000,
    });
    expect(calculateSaleAmounts(15, false)).toEqual({ supplyAmount: 15, vatAmount: 1, totalAmount: 16 });
  });

  it('부가세 포함이면 합계는 그대로 두고 부가세를 뗀다', () => {
    expect(calculateSaleAmounts(11000, true)).toEqual({ supplyAmount: 10000, vatAmount: 1000, totalAmount: 11000 });
    expect(calculateSaleAmounts(10000, true)).toEqual({ supplyAmount: 9091, vatAmount: 909, totalAmount: 10000 });
  });
});
