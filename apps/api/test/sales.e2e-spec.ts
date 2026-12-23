import type { PaymentItem, PaymentList } from './../src/interfaces/payment.interface.js';
import type { ReceivableDetail } from './../src/interfaces/receivable.interface.js';
import type { SaleDetail, SaleList, SellableList } from './../src/interfaces/sale.interface.js';
import { createCompanyApp, type CompanyApp } from './helpers/company-app.js';

describe('판매 (e2e)', () => {
  let t: CompanyApp;
  let call: CompanyApp['call'];

  type Body = Record<string, unknown>;

  beforeAll(async () => {
    t = await createCompanyApp();
    ({ call } = t);
  });

  afterAll(() => t.close());

  // 토너 10개, 복합기 한 대, 설치비, 거래처가 있는 회사
  async function setup() {
    const company = await t.newCompany();
    const { token, companyId } = company;
    const send = (method: 'post' | 'patch', path: string, body: Body, as = token) =>
      call(method, path, as, companyId).send(body);
    const create = async (path: string, body: Body) =>
      ((await send('post', path, body).expect(201)).body as { id: string }).id;
    const categoryId = await create('/product-categories', { name: '사무기기' });
    const newProduct = (name: string, productType: string, trackingType: string, override: Body = {}) =>
      create('/products', { name, categoryId, productType, trackingType, isSellable: true, ...override });
    const tonerId = await newProduct('검정 토너', 'CONSUMABLE', 'QUANTITY');
    await send('post', `/stocks/${tonerId}/adjustments`, { reason: 'ADJUSTMENT', quantityDelta: 10 }).expect(201);
    const machineId = await newProduct('복합기', 'EQUIPMENT', 'SERIAL', { isRentable: true });
    const newAsset = () => create('/assets', { productId: machineId });
    const assetId = await newAsset();
    const setupFeeId = await newProduct('설치비', 'SERVICE', 'NONE');
    const partnerId = await create('/partners', { partyType: 'BUSINESS', name: '가나상사' });

    const toner = { productId: tonerId, quantity: 2, unitPrice: 50000 };
    const machine = { assetId, quantity: 1, unitPrice: 800000 };
    const sell = (override: Body = {}, as = token) =>
      send('post', '/sales', { partnerId, soldOn: '2026-12-01', items: [toner], ...override }, as);
    const sold = async (override: Body = {}) => (await sell(override).expect(201)).body as SaleDetail;
    const list = async (query = '') =>
      (await call('get', `/sales?${query}`, token, companyId).expect(200)).body as SaleList;
    const stock = async () => {
      const row = await t.prisma.inventoryStock.findUniqueOrThrow({ where: { productId: tonerId } });
      const sum = await t.prisma.stockMovement.aggregate({
        where: { productId: tonerId },
        _sum: { quantityDelta: true },
      });
      expect(sum._sum.quantityDelta).toBe(row.quantity);
      return row.quantity;
    };
    const assetStatus = async (id = assetId) => (await t.prisma.asset.findUniqueOrThrow({ where: { id } })).status;
    return {
      ...company,
      send,
      newProduct,
      newAsset,
      tonerId,
      machineId,
      assetId,
      setupFeeId,
      partnerId,
      toner,
      machine,
      sell,
      sold,
      list,
      stock,
      assetStatus,
    };
  }

  it('등록하면 바로 출고되어 재고가 줄고 장비는 판매완료가 된다', async () => {
    const s = await setup();
    const sale = await s.sold({
      memo: ' 급함 ',
      items: [s.toner, s.machine, { productId: s.setupFeeId, quantity: 1, unitPrice: 30000 }],
    });
    expect(sale).toMatchObject({
      saleNo: 'SL-000001',
      status: 'SHIPPED',
      soldOn: '2026-12-01T00:00:00.000Z',
      shippedOn: '2026-12-01T00:00:00.000Z',
      vatIncluded: false,
      supplyAmount: 930000,
      vatAmount: 93000,
      totalAmount: 1023000,
      memo: '급함',
      partner: { name: '가나상사' },
      actorMember: { user: { name: '김대표' } },
      items: [
        { product: { name: '검정 토너' }, asset: null, quantity: 2, unitPrice: 50000, amount: 100000 },
        { product: { name: '복합기' }, asset: { id: s.assetId, assetNo: 'AS-00001' }, amount: 800000 },
        { product: { name: '설치비' }, asset: null, amount: 30000 },
      ],
    });
    expect(await s.stock()).toBe(8);
    expect(await s.assetStatus()).toBe('SOLD');
    const history = await t.prisma.assetStatusHistory.findFirstOrThrow({
      where: { assetId: s.assetId, toStatus: 'SOLD' },
    });
    expect(history).toMatchObject({ fromStatus: 'AVAILABLE', sourceType: 'SALES_ORDER', sourceId: sale.id });
    expect((await s.sold()).saleNo).toBe('SL-000002');
  });

  it('나중에 출고하면 출고할 때 재고와 장비 상태가 바뀐다', async () => {
    const s = await setup();
    const sale = await s.sold({ shipLater: true, items: [s.toner, s.machine] });
    expect(sale).toMatchObject({ status: 'WAITING', shippedOn: null });
    expect(await s.stock()).toBe(10);
    expect(await s.assetStatus()).toBe('AVAILABLE');

    const path = `/sales/${sale.id}/ship`;
    await s.send('post', path, { shippedOn: '2026-11-30' }).expect(400);
    await s.send('post', path, { shippedOn: '2099-01-01' }).expect(400);
    const staff = await t.newMember(s.companyId, 'STAFF');
    const res = await s.send('post', path, { shippedOn: '2026-12-03' }, staff).expect(200);
    expect(res.body).toMatchObject({ status: 'SHIPPED', shippedOn: '2026-12-03T00:00:00.000Z' });
    expect(await s.stock()).toBe(8);
    expect(await s.assetStatus()).toBe('SOLD');
    await s.send('post', path, { shippedOn: '2026-12-03' }).expect(409);
    expect(await s.stock()).toBe(8);
  });

  it('한 줄이라도 출고할 수 없으면 아무것도 바꾸지 않는다', async () => {
    const s = await setup();
    const res = await s.sell({ items: [s.machine, { ...s.toner, quantity: 11 }] }).expect(400);
    expect((res.body as Body).message).toBe('검정 토너: 재고가 부족합니다 (지금 10개)');
    expect(await s.assetStatus()).toBe('AVAILABLE');
    await t.prisma.asset.update({ where: { id: s.assetId }, data: { status: 'INSPECTING' } });
    await s.sell({ items: [s.toner, s.machine] }).expect(400);
    expect(await s.stock()).toBe(10);
    expect((await s.list()).total).toBe(0);
  });

  it('동시에 팔아도 재고가 0보다 작아지지 않고, 장비 한 대는 한 번만 팔린다', async () => {
    const s = await setup();
    const toners = await Promise.all([1, 2, 3].map(() => s.sell({ items: [{ ...s.toner, quantity: 4 }] })));
    expect(toners.map((res) => res.status).sort()).toEqual([201, 201, 400]);
    expect(await s.stock()).toBe(2);
    const machines = await Promise.all([1, 2, 3].map(() => s.sell({ items: [s.machine] })));
    expect(machines.map((res) => res.status).sort()).toEqual([201, 400, 400]);
    const { items } = await s.list();
    expect(new Set(items.map((sale) => sale.saleNo)).size).toBe(3);
  });

  it('취소하면 재고와 장비가 돌아오고, 취소한 기록은 남는다', async () => {
    const s = await setup();
    const sale = await s.sold({ items: [s.toner, { ...s.toner, unitPrice: 0 }, s.machine] });
    expect(await s.stock()).toBe(6);
    const path = `/sales/${sale.id}/cancel`;
    const staff = await t.newMember(s.companyId, 'STAFF');
    await s.send('post', path, {}, staff).expect(403);
    const res = await s.send('post', path, {}).expect(200);
    expect(res.body).toMatchObject({
      status: 'CANCELED',
      shippedOn: '2026-12-01T00:00:00.000Z',
      canceledByMember: { user: { name: '김대표' } },
    });
    expect(await s.stock()).toBe(10);
    expect(await s.assetStatus()).toBe('AVAILABLE');
    await s.send('post', path, {}).expect(409);
    expect(await s.stock()).toBe(10);
    // 돌아온 장비를 다시 팔 수 있다
    await s.sold({ items: [s.machine] });

    const waiting = await s.sold({ shipLater: true });
    await s.send('post', `/sales/${waiting.id}/cancel`, {}).expect(200);
    expect(await s.stock()).toBe(10);
    await s.send('post', `/sales/${waiting.id}/ship`, { shippedOn: '2026-12-03' }).expect(409);
  });

  it('거래처 없이 팔면 바로 받은 방법을 남긴다', async () => {
    const s = await setup();
    await s.sell({ partnerId: null }).expect(400);
    expect(await s.sold({ partnerId: null, paymentMethod: 'CASH' })).toMatchObject({
      partner: null,
      paymentMethod: 'CASH',
      dueDate: null,
      paidAmount: 110000,
    });
  });

  it('결제 기한은 거래처 결제일과 회사 설정을 따르고, 판매일보다 빠르지 않다', async () => {
    const s = await setup();
    const soldOn = '2026-11-15';
    expect((await s.sold({ soldOn })).dueDate).toBe('2026-12-31T00:00:00.000Z');
    await s.send('patch', `/partners/${s.partnerId}`, { defaultPaymentDay: 10 }).expect(200);
    expect((await s.sold({ soldOn })).dueDate).toBe('2026-12-10T00:00:00.000Z');
    await s.send('patch', '/company/billing-settings', { paymentDueMonth: 'SAME_MONTH' }).expect(200);
    expect((await s.sold({ soldOn })).dueDate).toBe('2026-11-15T00:00:00.000Z');
  });

  it('판매가에 부가세가 들어 있는지는 회사가 정하고, 이미 등록한 판매는 바뀌지 않는다', async () => {
    const s = await setup();
    const before = await s.sold();
    const change = (body: Body, as?: string) => s.send('patch', '/company/billing-settings', body, as);
    await change({ saleVatIncluded: true }, await t.newMember(s.companyId, 'STAFF')).expect(403);
    await change({ saleVatIncluded: null }).expect(400);
    expect((await change({ saleVatIncluded: true }).expect(200)).body).toMatchObject({ saleVatIncluded: true });
    expect(await s.sold()).toMatchObject({
      vatIncluded: true,
      supplyAmount: 90910,
      vatAmount: 9090,
      totalAmount: 100000,
    });
    const res = await call('get', `/sales/${before.id}`, s.token, s.companyId).expect(200);
    expect(res.body).toMatchObject({ vatIncluded: false, totalAmount: 110000 });
  });

  it('판매 대금은 미수에 나오고, 입금 한 번으로 청구서와 함께 기한이 빠른 것부터 채운다', async () => {
    const s = await setup();
    const { id: invoiceId } = await t.prisma.rentalInvoice.create({
      data: {
        companyId: s.companyId,
        partnerId: s.partnerId,
        actorMemberId: s.memberId,
        month: new Date('2026-11-01'),
        dueDate: new Date('2026-12-10'),
        supplyAmount: 100000,
        vatAmount: 0,
        totalAmount: 100000,
        contracts: [],
      },
    });
    // 기한 1월 31일, 11월 30일
    const late = await s.sold();
    const early = await s.sold({ soldOn: '2026-10-05', shipLater: true });
    expect(late.paidAmount).toBe(0);
    const receivable = async () =>
      (await call('get', `/receivables/${s.partnerId}`, s.token, s.companyId).expect(200)).body as ReceivableDetail;
    expect(await receivable()).toMatchObject({
      unpaidAmount: 320000,
      invoices: [{ id: invoiceId }],
      sales: [
        { id: late.id, saleNo: 'SL-000001', soldOn: '2026-12-01T00:00:00.000Z', unpaidAmount: 110000 },
        { id: early.id, dueDate: '2026-11-30T00:00:00.000Z', isOverdue: true },
      ],
    });
    const receivables = await call('get', '/receivables', s.token, s.companyId).expect(200);
    expect(receivables.body).toMatchObject({
      total: 1,
      unpaidAmount: 320000,
      items: [{ invoiceCount: 1, saleCount: 2, oldestDueDate: '2026-11-30T00:00:00.000Z' }],
    });

    const pay = (body: Body) =>
      s.send('post', '/payments', { partnerId: s.partnerId, receivedOn: '2026-12-02', method: 'CASH', ...body });
    const payment = (await pay({ amount: 250000 }).expect(201)).body as PaymentItem;
    expect(payment).toMatchObject({
      unusedAmount: 0,
      allocations: [
        { invoiceId, saleId: null, saleNo: null, amount: 100000 },
        { invoiceId: null, month: null, saleId: late.id, saleNo: 'SL-000001', amount: 40000 },
        { saleId: early.id, amount: 110000 },
      ],
    });
    expect(await receivable()).toMatchObject({ unpaidAmount: 70000, invoices: [], sales: [{ id: late.id }] });
    expect((await s.list()).items.map((sale) => sale.paidAmount)).toEqual([110000, 40000]);

    // 직접 고를 때도 남은 금액까지만, 청구서와 판매 중 하나에만 쓴다
    const allocate = (allocation: Body) => pay({ amount: 80000, allocations: [allocation] });
    await allocate({ saleId: late.id, amount: 70001 }).expect(409);
    await allocate({ saleId: late.id, invoiceId, amount: 1 }).expect(400);
    await allocate({ amount: 1 }).expect(400);
    await allocate({ saleId: late.id, amount: 70000 }).expect(201);

    const message = '입금이 기록된 판매입니다. 입금을 먼저 취소하세요';
    expect((await s.send('post', `/sales/${early.id}/cancel`, {}).expect(409)).body).toMatchObject({ message });
    await s.send('post', `/payments/${payment.id}/cancel`, {}).expect(200);
    await s.send('post', `/sales/${early.id}/cancel`, {}).expect(200);
    expect(await receivable()).toMatchObject({ unpaidAmount: 140000, sales: [{ id: late.id, unpaidAmount: 40000 }] });
    await allocate({ saleId: early.id, amount: 1 }).expect(409);
  });

  it('다른 거래처의 판매에는 입금을 쓸 수 없다', async () => {
    const s = await setup();
    const sale = await s.sold();
    const partner = await s.send('post', '/partners', { partyType: 'BUSINESS', name: '다라학원' }).expect(201);
    const { id: partnerId } = partner.body as { id: string };
    const allocations = [{ saleId: sale.id, amount: 1000 }];
    await s
      .send('post', '/payments', { partnerId, amount: 1000, receivedOn: '2026-12-02', method: 'CASH', allocations })
      .expect(409);
  });

  it('돈을 바로 받았으면 입금도 함께 기록한다', async () => {
    const s = await setup();
    const account = { bankName: '국민은행', accountNumber: '123-45', accountHolder: '테스트렌탈' };
    const res = await s.send('post', '/company/bank-accounts', account).expect(201);
    const { id: bankAccountId } = res.body as { id: string };
    const sale = await s.sold({ paymentMethod: 'BANK_TRANSFER', bankAccountId });
    expect(sale).toMatchObject({ totalAmount: 110000, paidAmount: 110000, paymentMethod: null });
    const payments = (await call('get', '/payments', s.token, s.companyId).expect(200)).body as PaymentList;
    expect(payments).toMatchObject({
      total: 1,
      items: [
        {
          amount: 110000,
          method: 'BANK_TRANSFER',
          receivedOn: '2026-12-01T00:00:00.000Z',
          bankAccount: { id: bankAccountId },
          allocations: [{ saleId: sale.id, amount: 110000 }],
        },
      ],
    });

    // 계좌가 잘못되면 판매도 등록하지 않는다
    const other = await t.newCompany();
    const wrong = await call('post', '/company/bank-accounts', other.token, other.companyId).send(account).expect(201);
    await s.sell({ paymentMethod: 'CARD', bankAccountId: (wrong.body as { id: string }).id }).expect(404);
    expect((await s.list()).total).toBe(1);
    expect(await s.stock()).toBe(8);

    // 0원이면 받을 돈도 입금 기록도 없다
    await s.sold({ paymentMethod: 'CASH', items: [{ ...s.toner, unitPrice: 0 }] });
    expect((await call('get', '/payments', s.token, s.companyId)).body).toMatchObject({ total: 1 });
    expect((await call('get', '/receivables', s.token, s.companyId)).body).toMatchObject({ total: 0 });
  });

  it.each([
    ['품목 없음', () => ({ items: [] })],
    ['앞으로의 날짜', () => ({ soldOn: '2099-01-01' })],
    ['수량 0', (s: Setup) => ({ items: [{ ...s.toner, quantity: 0 }] })],
    ['음수 단가', (s: Setup) => ({ items: [{ ...s.toner, unitPrice: -1 }] })],
    ['장비 두 대', (s: Setup) => ({ items: [{ ...s.machine, quantity: 2 }] })],
    ['같은 장비 두 번', (s: Setup) => ({ items: [s.machine, s.machine] })],
    ['장비를 고르지 않음', (s: Setup) => ({ items: [{ ...s.toner, productId: s.machineId }] })],
    ['품목과 장비를 함께 보냄', (s: Setup) => ({ items: [{ ...s.machine, productId: s.machineId }] })],
    ['너무 큰 금액', (s: Setup) => ({ items: [{ ...s.toner, unitPrice: 2_147_483_647 }] })],
  ])('%s: 400', async (_name, wrong) => {
    const s = await setup();
    await s.sell(wrong(s)).expect(400);
  });

  it('판매하지 않는 품목, 단종한 품목, 이미 판 장비는 등록할 수 없다', async () => {
    const s = await setup();
    const rentOnly = await s.newProduct('렌탈 복합기', 'EQUIPMENT', 'SERIAL', { isRentable: true, isSellable: false });
    const asset = await s.send('post', '/assets', { productId: rentOnly }).expect(201);
    const rentOnlyAsset = { ...s.machine, assetId: (asset.body as { id: string }).id };
    await s.sell({ items: [rentOnlyAsset] }).expect(400);
    await s.sold({ items: [s.machine] });
    await s.sell({ shipLater: true, items: [s.machine] }).expect(400);
    await t.prisma.product.update({ where: { id: s.tonerId }, data: { status: 'DISCONTINUED' } });
    await s.sell().expect(400);
  });

  it('다른 회사의 거래처·품목·장비로는 팔 수 없고, 판매도 볼 수 없다', async () => {
    const s = await setup();
    const other = await setup();
    await s.sell({ partnerId: other.partnerId }).expect(404);
    await s.sell({ items: [other.toner] }).expect(404);
    await s.sell({ items: [other.machine] }).expect(404);
    const { id } = await other.sold();
    await call('get', `/sales/${id}`, s.token, s.companyId).expect(404);
    await s.send('post', `/sales/${id}/ship`, { shippedOn: '2026-12-03' }).expect(404);
    await s.send('post', `/sales/${id}/cancel`, {}).expect(404);
    expect((await s.list()).total).toBe(0);
  });

  it('지금 팔 수 있는 품목과 대기 중인 장비만 찾는다', async () => {
    const s = await setup();
    const soldAssetId = await s.newAsset();
    await s.sold({ items: [s.toner, { ...s.machine, assetId: soldAssetId }] });
    await s.newProduct('렌탈 복합기', 'EQUIPMENT', 'SERIAL', { isRentable: true, isSellable: false });
    const discontinued = await s.newProduct('단종 토너', 'CONSUMABLE', 'QUANTITY');
    await t.prisma.product.update({ where: { id: discontinued }, data: { status: 'DISCONTINUED' } });
    const find = async (query = '') =>
      (await call('get', `/sales/sellables?${query}`, s.token, s.companyId).expect(200)).body as SellableList;
    expect(await find()).toMatchObject({
      total: 3,
      items: [
        { id: s.tonerId, name: '검정 토너', asset: null, stock: 8 },
        { id: s.assetId, name: '복합기', asset: { assetNo: 'AS-00001' }, stock: null },
        { id: s.setupFeeId, name: '설치비', asset: null, stock: null },
      ],
    });
    expect((await find('q=as-00001')).items.map(({ id }) => id)).toEqual([s.assetId]);
    expect((await find(`q=${encodeURI('토너')}`)).items.map(({ id }) => id)).toEqual([s.tonerId]);
    expect(await find('size=1')).toMatchObject({ total: 3, items: [{ id: s.tonerId }] });
  });

  it('상태, 달, 거래처, 검색어로 찾고 최근 판매부터 보여 준다', async () => {
    const s = await setup();
    await s.sold({ soldOn: '2026-11-30' });
    await s.sold({ items: [s.machine, s.toner] });
    await s.sold({ partnerId: null, paymentMethod: 'CASH', shipLater: true });
    const numbers = async (query: string) => (await s.list(query)).items.map((sale) => sale.saleNo);
    expect(await numbers('')).toEqual(['SL-000003', 'SL-000002', 'SL-000001']);
    expect(await numbers('status=WAITING')).toEqual(['SL-000003']);
    expect(await numbers('month=2026-11')).toEqual(['SL-000001']);
    expect(await numbers(`partnerId=${s.partnerId}`)).toEqual(['SL-000002', 'SL-000001']);
    expect(await numbers('q=AS-00001')).toEqual(['SL-000002']);
    expect(await numbers(`q=${encodeURI('가나')}`)).toEqual(['SL-000002', 'SL-000001']);
    expect(await s.list('page=2&size=1')).toMatchObject({
      total: 3,
      items: [{ firstItemName: '복합기', itemCount: 2 }],
    });
  });

  type Setup = Awaited<ReturnType<typeof setup>>;
});
