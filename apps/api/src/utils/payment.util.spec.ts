import { allocateInOrder } from './payment.util.js';

describe('allocateInOrder', () => {
  const invoices = [
    { id: '11월', unpaidAmount: 100000 },
    { id: '12월', unpaidAmount: 100000 },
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

  it('채울 청구서가 없으면 쓰지 않는다', () => {
    expect(allocateInOrder(10000, [])).toEqual([]);
  });
});
