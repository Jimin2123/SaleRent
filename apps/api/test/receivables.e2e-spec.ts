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
