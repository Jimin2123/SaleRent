import type { RentalInvoiceDetail, RentalInvoiceList } from './../src/interfaces/rental-invoice.interface.js';
import { createCompanyApp, type CompanyApp } from './helpers/company-app.js';

// 금액 계산의 여러 경우는 src/utils/rental-invoice.util.spec.ts에서 확인한다
describe('월 청구서 (e2e)', () => {
  let t: CompanyApp;
  let call: CompanyApp['call'];

  type Body = Record<string, unknown>;
  type Created = { id: string } & Body;

  beforeAll(async () => {
    t = await createCompanyApp();
    ({ call } = t);
  });

  afterAll(async () => {
    await t.close();
  });

  async function setup() {
    const company = await t.newCompany();
    const { token, companyId } = company;
    const send = (method: 'post' | 'patch', path: string, body: Body, as = token) =>
      call(method, path, as, companyId).send(body);
    const make = async (path: string, body: Body) => (await send('post', path, body).expect(201)).body as Created;
    const category = await make('/product-categories', { name: '복합기' });
    const product = await make('/products', {
      name: '흑백 복합기',
      categoryId: category.id,
      productType: 'EQUIPMENT',
      trackingType: 'SERIAL',
      unit: 'DEVICE',
      isRentable: true,
    });
    const newAsset = () => make('/assets', { productId: product.id });
    // 10월 16일에 카운터 100으로 한 대가 나간 계약 (10월은 31일이라 16일 치)
    const newContract = async (partnerName: string, override: Body = {}) => {
      const partner = await make('/partners', { partyType: 'BUSINESS', name: partnerName });
      const asset = await newAsset();
      const fee = { monthlyFee: 93000, monoIncluded: 3100, monoUnitFee: 10 };
      const contract = await make('/rental-contracts', {
        partnerId: partner.id,
        startDate: '2026-10-16',
        endDate: '2029-10-15',
        items: [{ assetId: asset.id, ...fee }],
        ...override,
      });
      const [item] = contract.items as Created[];
      await make(`/rental-contracts/${contract.id}/dispatch`, {
        date: '2026-10-16',
        items: [{ itemId: item.id, mono: 100 }],
      });
      return { partner, contract, item, asset, fee };
    };
    const read = (month: string, readOn: string, itemId: string, mono: number) =>
      send('post', '/meter-readings', { month, readOn, items: [{ itemId, mono }] });
    const list = async (query: string) =>
      (await call('get', `/rental-invoices?${query}`, token, companyId).expect(200)).body as RentalInvoiceList;
    const get = async (partnerId: string, month: string) =>
      (await call('get', `/rental-invoices/${partnerId}?month=${month}`, token, companyId).expect(200))
        .body as RentalInvoiceDetail;
    const confirm = (month: string, partnerIds: string[], as = token) =>
      send('post', '/rental-invoices/confirm', { month, partnerIds }, as);
    const cancel = (month: string, partnerId: string, as = token) =>
      send('post', `/rental-invoices/${partnerId}/cancel`, { month }, as);
    return { ...company, send, make, newAsset, newContract, read, list, get, confirm, cancel };
  }

  it('거래처마다 계산한 청구서를 보여 주고, 검침이 빠지면 확정할 수 없다', async () => {
    const s = await setup();
    const a = await s.newContract('가나상사');
    const b = await s.newContract('다라학원');
    expect(await s.list('month=2026-09')).toMatchObject({ total: 0, partnerCount: 0, totalAmount: 0 });

    // 16/31일: 48,000원, 기본 1,600매
    await s.read('2026-10', '2026-10-31', a.item.id, 1800).expect(204);
    const list = await s.list('month=2026-10');
    expect(list).toMatchObject({ total: 2, partnerCount: 2, confirmedCount: 0, totalAmount: 53900 + 52800 });
    expect(list.items).toEqual([
      {
        partner: { id: a.partner.id, name: '가나상사' },
        status: 'DRAFT',
        confirmedAt: null,
        paidAmount: 0,
        dueDate: '2026-11-30T00:00:00.000Z',
        deviceCount: 1,
        missingCount: 0,
        supplyAmount: 49000,
        vatAmount: 4900,
        totalAmount: 53900,
      },
      expect.objectContaining({ partner: { id: b.partner.id, name: '다라학원' }, missingCount: 1 }),
    ]);
    expect((await s.list(`month=2026-10&q=${encodeURI('학원')}`)).total).toBe(1);
    expect((await s.list('month=2026-10&page=2&size=1')).items[0].partner.name).toBe('다라학원');

    const detail = await s.get(a.partner.id, '2026-10');
    expect(detail).toMatchObject({
      month: '2026-10',
      status: 'DRAFT',
      contracts: [
        {
          contractNo: 'RC-000001',
          lines: [{ days: 16, baseAmount: 48000, mono: { included: 1600, used: 1700, excess: 100, amount: 1000 } }],
        },
      ],
    });
    expect((await s.get(b.partner.id, '2026-10')).missing).toEqual([
      { itemId: b.item.id, assetNo: 'AS-00002', month: '2026-10' },
    ]);

    // 한 곳이라도 확정할 수 없으면 모두 확정하지 않는다
    const refused = await s.confirm('2026-10', [a.partner.id, b.partner.id]).expect(409);
    expect((refused.body as Body).message).toBe('다라학원: AS-00002의 2026-10 검침이 없어 확정할 수 없습니다');
    expect((await s.list('month=2026-10')).confirmedCount).toBe(0);
    await call('get', '/rental-invoices?month=2099-01', s.token, s.companyId).expect(400);
    await s.confirm('2099-01', [a.partner.id]).expect(400);
    await s.confirm('2026-09', [a.partner.id]).expect(404);
  });

  it('확정하면 금액이 남고, 취소하기 전에는 근거를 바꿀 수 없다', async () => {
    const s = await setup();
    const { partner, contract, item, fee } = await s.newContract('가나상사');
    await s.read('2026-10', '2026-10-31', item.id, 1800).expect(204);
    await s.read('2026-11', '2026-11-30', item.id, 5000).expect(204);
    await s.confirm('2026-11', [partner.id]).expect(204);
    await s.confirm('2026-11', [partner.id]).expect(409);
    const confirmed = await s.get(partner.id, '2026-11');
    expect(confirmed).toMatchObject({ status: 'CONFIRMED', supplyAmount: 94000, missing: [] });
    expect(confirmed.confirmedAt).not.toBeNull();
    expect(confirmed.contracts[0].lines[0].segments[0].mono).toEqual({ start: 1800, end: 5000 });
    expect((await s.list('month=2026-11&status=CONFIRMED')).items).toMatchObject([{ deviceCount: 1 }]);
    expect((await s.list('month=2026-11&status=DRAFT')).total).toBe(0);

    const path = `/rental-contracts/${contract.id}`;
    const spare = await s.newAsset();
    const blocked = [
      () => s.read('2026-11', '2026-11-30', item.id, 5100),
      // 11월의 시작 카운터인 10월 검침도 바꿀 수 없다
      () => s.read('2026-10', '2026-10-31', item.id, 1900),
      () => s.send('post', `${path}/return`, { date: '2026-11-30', items: [{ itemId: item.id, mono: 5000 }] }),
      () => s.send('post', `${path}/terminate`, { date: '2026-11-30', items: [{ itemId: item.id, mono: 5000 }] }),
      () =>
        s.send('post', `${path}/items/${item.id}/replace`, {
          date: '2026-11-30',
          assetId: spare.id,
          returned: { mono: 5000 },
          dispatched: { mono: 0 },
        }),
    ];
    for (const request of blocked) {
      const res = await request().expect(409);
      expect((res.body as Body).message).toBe('2026-11 청구를 확정해서 바꿀 수 없습니다. 확정을 먼저 취소하세요');
    }
    const reading = await t.prisma.rentalMeterReading.findFirstOrThrow({
      where: { itemId: item.id, month: new Date('2026-11-01') },
    });
    await call('delete', `/meter-readings/${reading.id}`, s.token, s.companyId).expect(409);

    // 다음 달 일은 할 수 있고, 확정한 금액은 그대로다
    await s.read('2026-12', '2026-12-10', item.id, 6000).expect(204);
    await s.send('post', `${path}/fees`, {
      effectiveMonth: '2026-12',
      items: [{ itemId: item.id, ...fee, monthlyFee: 10000 }],
    });
    expect((await s.get(partner.id, '2026-11')).supplyAmount).toBe(94000);

    const payment = { partnerId: partner.id, amount: 3400, receivedOn: '2026-12-01', method: 'CASH' };
    const { id: paymentId } = await s.make('/payments', payment);
    expect(await s.get(partner.id, '2026-11')).toMatchObject({ totalAmount: 103400, paidAmount: 3400 });
    expect((await s.list('month=2026-11')).items[0].paidAmount).toBe(3400);
    await s.cancel('2026-11', partner.id).expect(409);
    await s.send('post', `/payments/${paymentId}/cancel`, {}).expect(200);

    await s.cancel('2026-11', partner.id).expect(204);
    await s.cancel('2026-11', partner.id).expect(404);
    await s.read('2026-11', '2026-11-30', item.id, 5100).expect(204);
    expect(await s.get(partner.id, '2026-11')).toMatchObject({ status: 'DRAFT', supplyAmount: 95000 });
  });

  it('이번 달 청구를 확정하면 이번 달 요금 변경·출고와 출고 취소를 막는다', async () => {
    const s = await setup();
    const month = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' }).slice(0, 7);
    const { partner, contract, item } = await s.newContract('가나상사', {
      items: [
        { assetId: (await s.newAsset()).id, monthlyFee: 1000, monoIncluded: 0, monoUnitFee: 0 },
        { assetId: (await s.newAsset()).id, monthlyFee: 2000 },
      ],
    });
    const waiting = (contract.items as Created[])[1];
    // 검침이 필요 없도록 카운터 있는 장비는 확정한 것처럼 청구서를 직접 넣는다
    await t.prisma.rentalInvoice.create({
      data: {
        month: new Date(`${month}-01`),
        dueDate: new Date(),
        supplyAmount: 0,
        vatAmount: 0,
        totalAmount: 0,
        contracts: [],
        companyId: s.companyId,
        partnerId: partner.id,
        actorMemberId: s.memberId,
      },
    });
    const path = `/rental-contracts/${contract.id}`;
    await s.send('post', `${path}/dispatch`, { date: `${month}-01`, items: [{ itemId: waiting.id }] }).expect(409);
    await s
      .send('post', `${path}/fees`, { effectiveMonth: month, items: [{ itemId: waiting.id, monthlyFee: 1 }] })
      .expect(409);
    await s.send('post', `${path}/items/${item.id}/cancel-dispatch`, {}).expect(409);
  });

  it('확정과 검침 수정이 겹쳐도 확정한 카운터와 검침이 같다', async () => {
    const s = await setup();
    const { partner, item } = await s.newContract('가나상사');
    await s.read('2026-10', '2026-10-31', item.id, 1800).expect(204);
    await Promise.all([s.confirm('2026-10', [partner.id]), s.read('2026-10', '2026-10-31', item.id, 1900)]);
    const invoice = await s.get(partner.id, '2026-10');
    const reading = await t.prisma.rentalMeterReading.findFirstOrThrow({ where: { itemId: item.id } });
    expect(invoice.status).toBe('CONFIRMED');
    expect(invoice.contracts[0].lines[0].segments[0].mono?.end).toBe(reading.mono);
  });

  it('회사 기본 계산 방식은 새 계약에 복사되고, 계약마다 바꿀 수 있다', async () => {
    const s = await setup();
    const settings = async () =>
      (await call('get', '/company/billing-settings', s.token, s.companyId).expect(200)).body as Body;
    expect(await settings()).toEqual({
      prorationMethod: 'DAILY',
      paymentDueMonth: 'NEXT_MONTH',
      saleVatIncluded: false,
    });
    const before = await s.newContract('가나상사');
    await s.send('patch', '/company/billing-settings', { prorationMethod: 'FULL_MONTH' }).expect(200);
    await s.send('patch', '/company/billing-settings', { prorationMethod: null }).expect(400);
    expect(await settings()).toEqual({
      prorationMethod: 'FULL_MONTH',
      paymentDueMonth: 'NEXT_MONTH',
      saleVatIncluded: false,
    });
    const after = await s.newContract('다라학원');
    const chosen = await s.newContract('마바의원', { prorationMethod: 'DAILY' });
    expect([before, after, chosen].map(({ contract }) => contract.prorationMethod)).toEqual([
      'DAILY',
      'FULL_MONTH',
      'DAILY',
    ]);
    const baseAmount = async (partnerId: string) =>
      (await s.get(partnerId, '2026-10')).contracts[0].lines[0].baseAmount;
    expect(await baseAmount(before.partner.id)).toBe(48000);
    expect(await baseAmount(after.partner.id)).toBe(93000);

    const change = (as?: string) =>
      s.send('post', `/rental-contracts/${after.contract.id}/proration-method`, { prorationMethod: 'DAILY' }, as);
    const staff = await t.newMember(s.companyId, 'STAFF');
    await change(staff).expect(403);
    await s.send('patch', '/company/billing-settings', { prorationMethod: 'DAILY' }, staff).expect(403);
    await change().expect(201);
    expect(await baseAmount(after.partner.id)).toBe(48000);
  });

  it('결제 기한은 회사 설정을 따르고, 확정한 청구서는 설정을 바꿔도 그대로다', async () => {
    const s = await setup();
    const { partner, item } = await s.newContract('가나상사', { paymentDay: 10 });
    await s.read('2026-10', '2026-10-31', item.id, 1800).expect(204);
    const dueDate = async () => (await s.get(partner.id, '2026-10')).dueDate;
    expect(await dueDate()).toBe('2026-11-10T00:00:00.000Z');
    await s.confirm('2026-10', [partner.id]).expect(204);

    await s.send('patch', '/company/billing-settings', { paymentDueMonth: null }).expect(400);
    const res = await s.send('patch', '/company/billing-settings', { paymentDueMonth: 'SAME_MONTH' }).expect(200);
    expect(res.body).toEqual({ prorationMethod: 'DAILY', paymentDueMonth: 'SAME_MONTH', saleVatIncluded: false });
    expect(await dueDate()).toBe('2026-11-10T00:00:00.000Z');
    await s.cancel('2026-10', partner.id).expect(204);
    expect(await dueDate()).toBe('2026-10-10T00:00:00.000Z');
  });

  it('직원은 볼 수만 있고, 다른 회사의 청구서는 보거나 확정할 수 없다', async () => {
    const s = await setup();
    const { partner, item } = await s.newContract('가나상사');
    await s.read('2026-10', '2026-10-31', item.id, 1800).expect(204);
    const staff = await t.newMember(s.companyId, 'STAFF');
    await call('get', '/rental-invoices?month=2026-10', staff, s.companyId).expect(200);
    await s.confirm('2026-10', [partner.id], staff).expect(403);
    await s.cancel('2026-10', partner.id, staff).expect(403);

    const other = await t.newCompany();
    const res = await call('get', '/rental-invoices?month=2026-10', other.token, other.companyId).expect(200);
    expect(res.body).toMatchObject({ total: 0, partnerCount: 0 });
    const path = `/rental-invoices/${partner.id}`;
    await call('get', `${path}?month=2026-10`, other.token, other.companyId).expect(404);
    await call('post', '/rental-invoices/confirm', other.token, other.companyId)
      .send({ month: '2026-10', partnerIds: [partner.id] })
      .expect(404);
    await s.confirm('2026-10', [partner.id]).expect(204);
    await call('post', `${path}/cancel`, other.token, other.companyId).send({ month: '2026-10' }).expect(404);
    expect((await s.get(partner.id, '2026-10')).status).toBe('CONFIRMED');
  });
});
