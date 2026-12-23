import type { ReceivableDetail, ReceivableList } from './../src/interfaces/receivable.interface.js';
import { todayInKorea } from './../src/utils/date.util.js';
import { createCompanyApp, type CompanyApp } from './helpers/company-app.js';

describe('미수 (e2e)', () => {
  let t: CompanyApp;
  let call: CompanyApp['call'];

  beforeAll(async () => {
    t = await createCompanyApp();
    ({ call } = t);
  });

  afterAll(() => t.close());

  async function setup() {
    const company = await t.newCompany();
    const { token, companyId, memberId } = company;
    const post = async (path: string, body: object) =>
      (await call('post', path, token, companyId).send(body)).body as { id: string };
    const newPartner = async (name: string) => (await post('/partners', { partyType: 'BUSINESS', name })).id;
    const newInvoice = async (partnerId: string, month: string, totalAmount: number, dueDate: string) => {
      const invoice = await t.prisma.rentalInvoice.create({
        data: {
          companyId,
          partnerId,
          actorMemberId: memberId,
          month: new Date(`${month}-01`),
          dueDate: new Date(dueDate),
          supplyAmount: totalAmount,
          vatAmount: 0,
          totalAmount,
          contracts: [],
        },
      });
      return invoice.id;
    };
    const pay = (partnerId: string, amount: number, override: object = {}) =>
      post('/payments', { partnerId, amount, receivedOn: '2026-12-01', method: 'CASH', ...override });
    const list = async (query = '') =>
      (await call('get', `/receivables?${query}`, token, companyId).expect(200)).body as ReceivableList;
    const get = async (partnerId: string) =>
      (await call('get', `/receivables/${partnerId}`, token, companyId).expect(200)).body as ReceivableDetail;
    return { ...company, post, newPartner, newInvoice, pay, list, get };
  }

  it('거래처별로 남은 금액과 기한이 지난 금액을 기한이 오래된 순으로 보여 준다', async () => {
    const s = await setup();
    const a = await s.newPartner('가나상사');
    const b = await s.newPartner('다라학원');
    const c = await s.newPartner('마바의원');
    await s.newInvoice(a, '2026-11', 100000, '2099-01-10');
    await s.newInvoice(b, '2026-10', 100000, '2026-11-10');
    await s.newInvoice(b, '2026-11', 100000, '2099-01-10');
    await s.newInvoice(c, '2026-10', 50000, '2026-11-10');
    await s.pay(b, 30000);
    // 다 받은 거래처는 빠진다
    await s.pay(c, 50000);

    const all = await s.list();
    expect(all).toMatchObject({ total: 2, unpaidAmount: 270000, overdueAmount: 70000 });
    expect(all.items).toEqual([
      {
        partner: { id: b, name: '다라학원' },
        invoiceCount: 2,
        saleCount: 0,
        serviceRequestCount: 0,
        oldestDueDate: '2026-11-10T00:00:00.000Z',
        unpaidAmount: 170000,
        overdueAmount: 70000,
        unusedAmount: 0,
      },
      expect.objectContaining({ partner: { id: a, name: '가나상사' }, unpaidAmount: 100000, overdueAmount: 0 }),
    ]);
    const overdue = await s.list('status=OVERDUE');
    expect(overdue).toMatchObject({ total: 1, unpaidAmount: 270000 });
    expect(overdue.items[0].partner.id).toBe(b);
    expect(await s.list(`q=${encodeURI('가나')}`)).toMatchObject({ total: 1, unpaidAmount: 100000 });
    expect((await s.list('page=2&size=1')).items[0].partner.id).toBe(a);
  });

  it('기한 당일은 지난 것으로 보지 않는다', async () => {
    const s = await setup();
    const partnerId = await s.newPartner('가나상사');
    await s.newInvoice(partnerId, '2026-10', 1000, todayInKorea());
    const yesterday = new Date(new Date(todayInKorea()).getTime() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    await s.newInvoice(partnerId, '2026-11', 2000, yesterday);
    expect((await s.get(partnerId)).invoices.map((invoice) => invoice.isOverdue)).toEqual([false, true]);
    expect((await s.get(partnerId)).overdueAmount).toBe(2000);
  });

  it('거래처의 남은 청구서와 쓰지 않은 돈을 보여 주고, 입금을 취소하면 되돌아온다', async () => {
    const s = await setup();
    const partnerId = await s.newPartner('가나상사');
    const november = await s.newInvoice(partnerId, '2026-11', 100000, '2099-01-10');
    const december = await s.newInvoice(partnerId, '2026-12', 100000, '2099-01-10');
    const payment = await s.pay(partnerId, 130000);
    await s.pay(partnerId, 5000, { allocations: [] });
    expect(await s.get(partnerId)).toEqual({
      partner: { id: partnerId, name: '가나상사' },
      unpaidAmount: 70000,
      overdueAmount: 0,
      unusedAmount: 5000,
      sales: [],
      serviceRequests: [],
      invoices: [
        {
          id: december,
          month: '2026-12-01T00:00:00.000Z',
          dueDate: '2099-01-10T00:00:00.000Z',
          totalAmount: 100000,
          paidAmount: 30000,
          unpaidAmount: 70000,
          isOverdue: false,
        },
      ],
    });
    expect((await s.list()).items[0]).toMatchObject({ unpaidAmount: 70000, unusedAmount: 5000 });

    await s.post(`/payments/${payment.id}/cancel`, {});
    const restored = await s.get(partnerId);
    expect(restored).toMatchObject({ unpaidAmount: 200000, unusedAmount: 5000 });
    expect(restored.invoices.map((invoice) => invoice.id)).toEqual([november, december]);
  });

  it('완료한 AS의 청구금액을 받고, 받은 동안에는 다시 열 수 없다', async () => {
    const s = await setup();
    const partnerId = await s.newPartner('가나상사');
    const newService = async (symptom: string, laborFee: number) => {
      const { id } = await s.post('/service-requests', { partnerId, symptom });
      const charge = { laborFee, hasVat: false, parts: [] };
      await call('put', `/service-requests/${id}/charge`, s.token, s.companyId).send(charge).expect(200);
      return id;
    };
    const act = (id: string, action: string) =>
      call('post', `/service-requests/${id}/${action}`, s.token, s.companyId).send({});
    const jam = await newService('종이 걸림', 50000);
    const free = await newService('소음', 0);
    // 완료하기 전에는 받을 돈이 아니다
    expect(await s.list()).toMatchObject({ total: 0, unpaidAmount: 0 });
    await act(jam, 'complete').expect(200);
    await act(free, 'complete').expect(200);
    const invoice = await s.newInvoice(partnerId, '2026-11', 100000, '2026-12-10');
    expect((await s.list()).items).toMatchObject([
      { invoiceCount: 1, saleCount: 0, serviceRequestCount: 1, unpaidAmount: 150000, overdueAmount: 100000 },
    ]);
    expect((await s.get(partnerId)).serviceRequests).toMatchObject([
      { id: jam, symptom: '종이 걸림', totalAmount: 50000, paidAmount: 0, unpaidAmount: 50000, isOverdue: false },
    ]);

    // 기한이 빠른 청구서부터 채우고 AS를 채운다
    const payment = await s.pay(partnerId, 120000);
    expect(payment).toMatchObject({
      allocations: [
        { invoiceId: invoice, serviceRequestId: null, symptom: null, amount: 100000 },
        { invoiceId: null, saleId: null, serviceRequestId: jam, symptom: '종이 걸림', amount: 20000 },
      ],
    });
    const service = await call('get', `/service-requests/${jam}`, s.token, s.companyId).expect(200);
    expect(service.body).toMatchObject({ totalAmount: 50000, paidAmount: 20000 });
    await act(jam, 'reopen').expect(409);

    const reallocate = (allocations: object[]) =>
      call('put', `/payments/${payment.id}/allocations`, s.token, s.companyId).send({ allocations });
    await reallocate([{ serviceRequestId: jam, amount: 50001 }]).expect(409);
    await reallocate([{ serviceRequestId: free, amount: 1 }]).expect(409);
    await reallocate([{ serviceRequestId: jam, invoiceId: invoice, amount: 1 }]).expect(400);
    await reallocate([{ amount: 1 }]).expect(400);
    await reallocate([{ serviceRequestId: jam, amount: 50000 }]).expect(200);
    expect((await s.get(partnerId)).serviceRequests).toEqual([]);

    await s.post(`/payments/${payment.id}/cancel`, {});
    await act(jam, 'reopen').expect(200);
    expect(await s.get(partnerId)).toMatchObject({ unpaidAmount: 100000, serviceRequests: [] });
  });

  it('다시 여는 것과 입금이 겹치면 하나만 된다', async () => {
    const s = await setup();
    const partnerId = await s.newPartner('가나상사');
    const { id } = await s.post('/service-requests', { partnerId, symptom: '종이 걸림' });
    const send = (method: 'post' | 'put', path: string, body: object) =>
      call(method, path, s.token, s.companyId).send(body);
    await send('put', `/service-requests/${id}/charge`, { laborFee: 50000, hasVat: false, parts: [] }).expect(200);
    await send('post', `/service-requests/${id}/complete`, {}).expect(200);
    const allocations = [{ serviceRequestId: id, amount: 50000 }];
    const results = await Promise.all([
      send('post', '/payments', { partnerId, amount: 50000, receivedOn: '2026-12-01', method: 'CASH', allocations }),
      send('post', `/service-requests/${id}/reopen`, {}),
    ]);
    expect([
      [201, 409],
      [409, 200],
    ]).toContainEqual(results.map((res) => res.status));
  });

  it('직원도 볼 수 있고, 다른 회사의 미수는 안 보인다', async () => {
    const s = await setup();
    const partnerId = await s.newPartner('가나상사');
    await s.newInvoice(partnerId, '2026-11', 100000, '2099-01-10');
    const staff = await t.newMember(s.companyId, 'STAFF');
    await call('get', '/receivables', staff, s.companyId).expect(200);

    const other = await setup();
    expect(await other.list()).toMatchObject({ total: 0, unpaidAmount: 0 });
    await call('get', `/receivables/${partnerId}`, other.token, other.companyId).expect(404);
  });
});
