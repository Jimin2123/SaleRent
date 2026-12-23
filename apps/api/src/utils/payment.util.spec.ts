import { allocateInOrder } from './payment.util.js';

describe('allocateInOrder', () => {
  const invoices = [
    { invoiceId: '11월', unpaidAmount: 100000 },
    { invoiceId: '12월', unpaidAmount: 100000 },
  ];

  it.each([
    ['첫 청구서의 일부', 30000, [['11월', 30000]]],
    ['첫 청구서만큼', 100000, [['11월', 100000]]],
    [
      '다음 청구서의 일부까지',
      150000,
      [
        ['11월', 100000],
        ['12월', 50000],
      ],
    ],
    [
      '모두 채우고 남음',
      250000,
      [
        ['11월', 100000],
        ['12월', 100000],
      ],
    ],
  ] as const)('%s', (_name, amount, expected) => {
    const result = allocateInOrder(amount, invoices);
    expect(result).toEqual(expected.map(([invoiceId, used]) => ({ invoiceId, amount: used })));
  });

  it('청구서와 판매를 앞에서부터 함께 채운다', () => {
    expect(allocateInOrder(150000, [{ saleId: '판매', unpaidAmount: 70000 }, ...invoices])).toEqual([
      { saleId: '판매', amount: 70000 },
      { invoiceId: '11월', amount: 80000 },
    ]);
  });

  it('채울 청구서가 없으면 쓰지 않는다', () => {
    expect(allocateInOrder(10000, [])).toEqual([]);
  });
});
