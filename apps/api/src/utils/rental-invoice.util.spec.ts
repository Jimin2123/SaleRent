import type { BillableItem } from '../interfaces/rental-invoice.interface.js';
import { calculateInvoice, invoiceDueDate } from './rental-invoice.util.js';

// 2026년 11월은 30일이다
describe('calculateInvoice', () => {
  const date = (value: string) => new Date(`${value}T00:00:00Z`);
  const CONTRACT: BillableItem['contract'] = {
    id: 'c1',
    contractNo: 'RC-000001',
    renewedFromId: null,
    allowanceMethod: 'PER_ASSET',
    prorationMethod: 'DAILY',
    paymentMethod: null,
    paymentDay: null,
  };

  // 6월에 카운터 0으로 나가 10월 말 1,000, 11월 말 4,500인 흑백 장비. 기본 90,000원에 3,000매, 초과 10원
  function item(id: string, override: Partial<BillableItem> = {}): BillableItem {
    const contract = override.contract ?? CONTRACT;
    return {
      id,
      contractId: contract.id,
      contract,
      companyId: 'company',
      partnerId: 'partner',
      assetId: `asset-${id}`,
      asset: { assetNo: `AS-${id}`, product: { name: '복합기' } },
      siteId: null,
      site: null,
      monthlyFee: 90000,
      monoIncluded: 3000,
      monoUnitFee: 10,
      colorIncluded: null,
      colorUnitFee: null,
      dispatchedAt: date('2026-06-10'),
      monoStart: 0,
      colorStart: null,
      returnedAt: null,
      monoEnd: null,
      colorEnd: null,
      terminatedAt: null,
      replacesId: null,
      sortOrder: 0,
      createdAt: date('2026-06-01'),
      updatedAt: date('2026-06-01'),
      readings: [reading('2026-10', 1000), reading('2026-11', 4500)],
      feeChanges: [],
      ...override,
    };
  }
  const reading = (month: string, mono: number | null, color: number | null = null) => ({
    month: date(`${month}-01`),
    mono,
    color,
  });
  const calc = (...items: BillableItem[]) => calculateInvoice('2026-11', items);
  const line = (...items: BillableItem[]) => calc(...items).contracts[0].lines[0];

  it('한 달 내내 쓴 장비는 기본 임대료에 초과 요금을 더하고 부가세를 따로 계산한다', () => {
    const invoice = calc(item('1'));
    expect(invoice).toMatchObject({ supplyAmount: 95000, vatAmount: 9500, totalAmount: 104500, missing: [] });
    expect(invoice.contracts[0].lines[0]).toMatchObject({
      days: 30,
      baseAmount: 90000,
      mono: { included: 3000, used: 3500, excess: 500, unitFee: 10, amount: 5000 },
      color: null,
      segments: [{ from: '2026-11-01', to: '2026-11-30', mono: { start: 1000, end: 4500 }, color: null }],
    });
  });

  it('기본 매수보다 적게 쓰면 초과 요금이 없다', () => {
    expect(calc(item('1', { readings: [reading('2026-10', 1000), reading('2026-11', 1500)] })).supplyAmount).toBe(
      90000,
    );
  });

  it('컬러는 흑백과 따로 센다', () => {
    const color = item('1', {
      colorIncluded: 100,
      colorUnitFee: 100,
      readings: [reading('2026-10', 1000, 50), reading('2026-11', 1500, 170)],
    });
    expect(line(color).color).toEqual({ included: 100, used: 120, excess: 20, unitFee: 100, amount: 2000 });
    expect(calc(color).supplyAmount).toBe(92000);
  });

  describe('달 중간', () => {
    const started = { dispatchedAt: date('2026-11-16'), monoStart: 100, readings: [reading('2026-11', 1700)] };

    it('날짜로 나누면 나간 날부터 세고 기본 매수도 같은 비율로 나눈다', () => {
      expect(line(item('1', started))).toMatchObject({
        days: 15,
        baseAmount: 45000,
        mono: { included: 1500, used: 1600, excess: 100, amount: 1000 },
      });
    });

    it('한 달 치를 받으면 기본 임대료와 기본 매수를 나누지 않는다', () => {
      const contract = { ...CONTRACT, prorationMethod: 'FULL_MONTH' as const };
      expect(line(item('1', { ...started, contract }))).toMatchObject({
        days: 30,
        baseAmount: 90000,
        mono: { included: 3000, used: 1600, excess: 0 },
      });
    });

    it('돌아온 날까지 세고, 그 달 검침이 있어도 반납 카운터까지 계산한다', () => {
      const returned = { returnedAt: date('2026-11-10'), terminatedAt: date('2026-11-10'), monoEnd: 4700 };
      expect(line(item('1', returned))).toMatchObject({
        days: 10,
        baseAmount: 30000,
        mono: { included: 1000, used: 3700, excess: 2700 },
        segments: [{ from: '2026-11-01', to: '2026-11-10', mono: { start: 1000, end: 4700 } }],
      });
    });

    it('나눈 금액의 원 미만은 버린다', () => {
      expect(line(item('1', { ...started, monthlyFee: 10001 })).baseAmount).toBe(5000);
    });
  });

  describe('교체', () => {
    const old = item('1', { returnedAt: date('2026-11-10'), monoEnd: 2500 });
    const next = (dispatchedAt: string) =>
      item('2', {
        replacesId: '1',
        dispatchedAt: date(dispatchedAt),
        monoStart: 7000,
        readings: [reading('2026-11', 8600)],
      });

    it('같은 날 교체하면 두 장비의 매수를 합쳐 한 대로 계산하고 하루도 겹치지 않는다', () => {
      const invoice = calc(next('2026-11-10'), old);
      expect(invoice.contracts[0].lines).toHaveLength(1);
      // 1,500 + 1,600 = 3,100매
      expect(invoice.contracts[0].lines[0]).toMatchObject({
        assetNo: 'AS-2',
        days: 30,
        baseAmount: 90000,
        mono: { included: 3000, used: 3100, excess: 100 },
        segments: [{ assetNo: 'AS-1' }, { assetNo: 'AS-2' }],
      });
    });

    it('나중에 대체 장비를 보내면 비어 있던 날은 빼고, 한 달 치를 받는 계약이면 한 번만 받는다', () => {
      expect(line(old, next('2026-11-21'))).toMatchObject({ days: 20, baseAmount: 60000 });
      const contract = { ...CONTRACT, prorationMethod: 'FULL_MONTH' as const };
      const full = calc({ ...old, contract }, { ...next('2026-11-21'), contract });
      expect(full.contracts[0].lines).toMatchObject([{ days: 30, baseAmount: 90000 }]);
    });

    it('지난달에 교체했으면 새 장비만 계산한다', () => {
      const swapped = item('2', { replacesId: 'gone', dispatchedAt: date('2026-10-20') });
      expect(line(swapped)).toMatchObject({ days: 30, mono: { used: 3500 } });
    });
  });

  it('재계약한 달은 한 달 치를 받는 계약이어도 두 계약이 날짜로 나누고, 넘긴 날은 새 계약에서 센다', () => {
    const contract = { ...CONTRACT, prorationMethod: 'FULL_MONTH' as const };
    const handover = date('2026-11-11');
    const old = item('1', { contract, returnedAt: handover, terminatedAt: handover, monoEnd: 2000 });
    const renewed = item('2', {
      contract: { ...contract, id: 'c2', contractNo: 'RC-000002', renewedFromId: 'c1' },
      assetId: old.assetId,
      dispatchedAt: handover,
      monoStart: 2000,
      monthlyFee: 60000,
    });
    const { contracts } = calc(renewed, old);
    expect(contracts.map((c) => c.contractNo)).toEqual(['RC-000001', 'RC-000002']);
    expect(contracts[0].lines[0]).toMatchObject({ days: 10, baseAmount: 30000, mono: { included: 1000, used: 1000 } });
    expect(contracts[1].lines[0]).toMatchObject({ days: 20, baseAmount: 40000, mono: { included: 2000, used: 2500 } });
  });

  it('그 달에 적용되는 요금으로 계산하고, 다음 달부터 바뀌는 요금은 쓰지 않는다', () => {
    const fee = { monoIncluded: 3000, monoUnitFee: 20, colorIncluded: null, colorUnitFee: null };
    const changed = item('1', {
      feeChanges: [
        { ...fee, monthlyFee: 70000, effectiveMonth: date('2026-11-01') },
        { ...fee, monthlyFee: 50000, effectiveMonth: date('2026-12-01') },
      ],
    });
    expect(calc(changed).supplyAmount).toBe(80000);
  });

  it('합산 계약은 매수를 모두 더해 초과를 한 번만 계산한다', () => {
    const contract = { ...CONTRACT, allowanceMethod: 'POOLED' as const };
    const heavy = item('1', { contract });
    const light = item('2', { contract, sortOrder: 1, readings: [reading('2026-10', 0), reading('2026-11', 2600)] });
    const noCounter = item('3', { contract, sortOrder: 2, monoIncluded: null, monoUnitFee: null, readings: [] });
    const [result] = calc(light, noCounter, heavy).contracts;
    expect(result.lines.map((l) => l.assetNo)).toEqual(['AS-1', 'AS-2', 'AS-3']);
    expect(result.lines[0].mono).toMatchObject({ used: 3500, excess: 0, amount: 0 });
    // 3,500 + 2,600 - 6,000 = 100매
    expect(result.pooled).toEqual({
      mono: { included: 6000, used: 6100, excess: 100, unitFee: 10, amount: 1000 },
      color: null,
    });
    expect(result.amount).toBe(271000);
  });

  it('이번 달이나 지난달 검침이 빠진 장비를 알려 주고, 검침하지 않는 장비는 빼고 본다', () => {
    const invoice = calc(
      item('1', { readings: [] }),
      item('2', { readings: [reading('2026-10', 1000)] }),
      item('3', { monoIncluded: null, monoUnitFee: null, readings: [] }),
    );
    expect(invoice.missing).toEqual([
      { itemId: '1', assetNo: 'AS-1', month: '2026-10' },
      { itemId: '1', assetNo: 'AS-1', month: '2026-11' },
      { itemId: '2', assetNo: 'AS-2', month: '2026-11' },
    ]);
    expect(invoice.contracts[0].lines[1].mono).toMatchObject({ used: null, excess: 0, amount: 0 });
    expect(invoice.supplyAmount).toBe(270000);
  });
});

describe('invoiceDueDate', () => {
  it.each([
    ['다음 달 결제일', '2026-11', [10], 'NEXT_MONTH', '2026-12-10'],
    ['그 달 결제일', '2026-11', [10], 'SAME_MONTH', '2026-11-10'],
    ['해를 넘김', '2026-12', [25], 'NEXT_MONTH', '2027-01-25'],
    ['말일보다 큰 결제일은 말일', '2027-01', [31], 'NEXT_MONTH', '2027-02-28'],
    ['결제일이 없으면 말일', '2026-11', [null], 'NEXT_MONTH', '2026-12-31'],
    ['계약마다 다르면 가장 빠른 날', '2026-11', [25, null, 5], 'NEXT_MONTH', '2026-12-05'],
  ] as const)('%s', (_name, month, days, dueMonth, expected) => {
    const contracts = days.map((paymentDay) => ({ paymentDay }));
    expect(invoiceDueDate(month, contracts, dueMonth).toISOString().slice(0, 10)).toBe(expected);
  });
});
