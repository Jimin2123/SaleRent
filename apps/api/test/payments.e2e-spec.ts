import type { PaymentItem, PaymentList } from './../src/interfaces/payment.interface.js';
import { createCompanyApp, type CompanyApp } from './helpers/company-app.js';

describe('입금 (e2e)', () => {
  let t: CompanyApp;
  let call: CompanyApp['call'];

  type Body = Record<string, unknown>;

  beforeAll(async () => {
    t = await createCompanyApp();
    ({ call } = t);
  });

  afterAll(() => t.close());

  // 확정 과정은 월 청구서 테스트에서 확인하므로 청구서를 DB에 직접 넣는다
  async function setup() {
    const company = await t.newCompany();
    const { token, companyId, memberId } = company;
    const send = (method: 'post' | 'patch' | 'put', path: string, body: Body, as = token) =>
      call(method, path, as, companyId).send(body);
    const newPartner = async (name: string) =>
      ((await send('post', '/partners', { partyType: 'BUSINESS', name }).expect(201)).body as { id: string }).id;
    const newInvoice = async (partnerId: string, month: string, totalAmount: number, dueDate = '2026-12-10') => {
      const { id } = await t.prisma.rentalInvoice.create({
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
      return id;
    };
    const pay = (partnerId: string, amount: number, override: Body = {}, as = token) =>
      send(
        'post',
        '/payments',
        { partnerId, amount, receivedOn: '2026-12-01', method: 'BANK_TRANSFER', ...override },
        as,
      );
    const paid = async (partnerId: string, amount: number, override: Body = {}) =>
      (await pay(partnerId, amount, override).expect(201)).body as PaymentItem;
    const list = async (query = '') =>
      (await call('get', `/payments?${query}`, token, companyId).expect(200)).body as PaymentList;
    return { ...company, send, newPartner, newInvoice, pay, paid, list };
  }

  const used = (payment: PaymentItem) => payment.allocations.map(({ invoiceId, amount }) => [invoiceId, amount]);

  it('오래된 청구서부터 채우고, 다 채우고 남은 돈은 거래처에 남긴다', async () => {
    const s = await setup();
    const partnerId = await s.newPartner('가나상사');
    const december = await s.newInvoice(partnerId, '2026-12', 100000);
    const november = await s.newInvoice(partnerId, '2026-11', 100000);

    const first = await s.paid(partnerId, 150000, { memo: '두 달 치' });
    expect(first).toMatchObject({
      amount: 150000,
      method: 'BANK_TRANSFER',
      memo: '두 달 치',
      receivedOn: '2026-12-01T00:00:00.000Z',
      partner: { name: '가나상사' },
      actorMember: { user: { name: '김대표' } },
      bankAccount: null,
      canceledAt: null,
      unusedAmount: 0,
    });
    expect(used(first)).toEqual([
      [november, 100000],
      [december, 50000],
    ]);
    const second = await s.paid(partnerId, 70000);
    expect(used(second)).toEqual([[december, 50000]]);
    expect(second.unusedAmount).toBe(20000);
    expect((await s.paid(partnerId, 10000)).unusedAmount).toBe(10000);
  });

  it('어느 청구서에 쓸지 직접 정하고, 남은 금액이나 입금액보다 많이 쓸 수 없다', async () => {
    const s = await setup();
    const partnerId = await s.newPartner('가나상사');
    await s.newInvoice(partnerId, '2026-11', 100000);
    const december = await s.newInvoice(partnerId, '2026-12', 100000);
    const allocate = (amount: number) => ({ allocations: [{ invoiceId: december, amount }] });

    const payment = await s.paid(partnerId, 80000, allocate(60000));
    expect(used(payment)).toEqual([[december, 60000]]);
    expect(payment.unusedAmount).toBe(20000);
    await s.pay(partnerId, 50000, allocate(40001)).expect(409);
    await s.pay(partnerId, 30000, allocate(40000)).expect(400);
    await s.pay(partnerId, 30000, { allocations: null }).expect(400);
    await s
      .pay(partnerId, 30000, { allocations: [...allocate(1).allocations, ...allocate(2).allocations] })
      .expect(400);
    expect((await s.paid(partnerId, 30000, { allocations: [] })).unusedAmount).toBe(30000);

    const other = await s.newInvoice(await s.newPartner('다라학원'), '2026-11', 100000);
    await s.pay(partnerId, 30000, { allocations: [{ invoiceId: other, amount: 10000 }] }).expect(409);
  });

  it('동시에 기록해도 청구액보다 많이 채우지 않는다', async () => {
    const s = await setup();
    const partnerId = await s.newPartner('가나상사');
    await s.newInvoice(partnerId, '2026-11', 100000);
    const payments = await Promise.all([1, 2, 3].map(() => s.paid(partnerId, 60000)));
    const total = payments.flatMap((payment) => payment.allocations).reduce((sum, { amount }) => sum + amount, 0);
    expect(total).toBe(100000);
    expect(payments.reduce((sum, { unusedAmount }) => sum + unusedAmount, 0)).toBe(80000);
  });

  it('입금이 기록된 청구서는 확정을 취소할 수 없다', async () => {
    const s = await setup();
    const partnerId = await s.newPartner('가나상사');
    await s.newInvoice(partnerId, '2026-11', 100000);
    await s.paid(partnerId, 1000);
    const res = await s.send('post', `/rental-invoices/${partnerId}/cancel`, { month: '2026-11' }).expect(409);
    expect((res.body as Body).message).toBe('입금이 기록된 청구서입니다. 입금을 먼저 취소하세요');
  });

  it('입금을 취소하면 청구서에 쓴 돈이 되돌아오고, 취소한 기록은 남는다', async () => {
    const s = await setup();
    const partnerId = await s.newPartner('가나상사');
    const invoiceId = await s.newInvoice(partnerId, '2026-11', 100000);
    const payment = await s.paid(partnerId, 120000);
    const path = `/payments/${payment.id}/cancel`;
    const staff = await t.newMember(s.companyId, 'STAFF');
    await s.send('post', path, {}, staff).expect(403);
    const other = await t.newCompany();
    await call('post', path, other.token, other.companyId).expect(404);

    const canceled = (await s.send('post', path, {}).expect(200)).body as PaymentItem;
    expect(canceled).toMatchObject({
      amount: 120000,
      allocations: [],
      unusedAmount: 0,
      canceledByMember: { user: { name: '김대표' } },
    });
    expect(canceled.canceledAt).not.toBeNull();
    await s.send('post', path, {}).expect(409);
    expect((await s.list()).total).toBe(1);
    // 같은 청구서를 다시 채울 수 있다
    expect(used(await s.paid(partnerId, 100000))).toEqual([[invoiceId, 100000]]);
  });

  it('남은 돈을 다음 청구서에 쓰고, 쓴 청구서를 바꿀 수 있다', async () => {
    const s = await setup();
    const partnerId = await s.newPartner('가나상사');
    const november = await s.newInvoice(partnerId, '2026-11', 100000);
    const payment = await s.paid(partnerId, 150000);
    const december = await s.newInvoice(partnerId, '2026-12', 100000);
    const path = `/payments/${payment.id}/allocations`;
    const staff = await t.newMember(s.companyId, 'STAFF');
    const reallocate = (amounts: [string, number][]) =>
      s.send('put', path, { allocations: amounts.map(([invoiceId, amount]) => ({ invoiceId, amount })) }, staff);

    const moved = [
      [november, 100000],
      [december, 50000],
    ] as [string, number][];
    const res = await reallocate(moved).expect(200);
    expect(used(res.body as PaymentItem)).toEqual(moved);
    expect(res.body).toMatchObject({ unusedAmount: 0 });

    // 거절되면 앞에 쓴 내역이 그대로 남는다
    await reallocate([[november, 100001]]).expect(409);
    await reallocate([
      [november, 100000],
      [december, 50001],
    ]).expect(400);
    await s.send('put', path, {}).expect(400);
    expect(used((await s.list()).items[0])).toEqual(moved);

    expect((await reallocate([]).expect(200)).body).toMatchObject({ allocations: [], unusedAmount: 150000 });
    const other = await t.newCompany();
    await call('put', path, other.token, other.companyId).send({ allocations: [] }).expect(404);
    await s.send('post', `/payments/${payment.id}/cancel`, {}).expect(200);
    await reallocate(moved).expect(409);
  });

  it('받은 계좌를 남기고, 사용 중지한 계좌는 고를 수 없다', async () => {
    const s = await setup();
    const partnerId = await s.newPartner('가나상사');
    const account = { bankName: '국민은행', accountNumber: '123-45', accountHolder: '테스트렌탈' };
    const res = await s.send('post', '/company/bank-accounts', account).expect(201);
    const { id: bankAccountId } = res.body as { id: string };
    expect((await s.paid(partnerId, 1000, { bankAccountId })).bankAccount).toEqual({
      id: bankAccountId,
      bankName: '국민은행',
      accountNumber: '123-45',
      alias: null,
    });
    await s.send('patch', `/company/bank-accounts/${bankAccountId}`, { isActive: false }).expect(200);
    await s.pay(partnerId, 1000, { bankAccountId }).expect(409);
    expect((await s.list()).items[0].bankAccount?.id).toBe(bankAccountId);
  });

  it.each([
    ['0원', { amount: 0 }],
    ['앞으로의 날짜', { receivedOn: '2099-01-01' }],
    ['없는 날짜', { receivedOn: '2026-02-30' }],
    ['없는 결제 수단', { method: 'POINT' }],
  ])('%s: 400', async (_name, wrong) => {
    const s = await setup();
    await s.pay(await s.newPartner('가나상사'), 1000, wrong).expect(400);
  });

  it('받은 달, 거래처, 거래처명으로 찾고 최신순으로 보여 준다', async () => {
    const s = await setup();
    const a = await s.newPartner('가나상사');
    const b = await s.newPartner('다라학원');
    await s.paid(a, 1000, { receivedOn: '2026-11-30' });
    await s.paid(a, 2000, { receivedOn: '2026-12-02' });
    await s.paid(b, 3000, { receivedOn: '2026-12-01' });
    const amounts = async (query: string) => (await s.list(query)).items.map((payment) => payment.amount);
    expect(await amounts('')).toEqual([2000, 3000, 1000]);
    expect(await amounts('month=2026-11')).toEqual([1000]);
    expect(await amounts(`partnerId=${a}`)).toEqual([2000, 1000]);
    expect(await amounts(`q=${encodeURI('학원')}`)).toEqual([3000]);
    expect(await s.list('page=2&size=2')).toMatchObject({ total: 3, items: [{ amount: 1000 }] });
  });

  it('직원도 기록할 수 있지만, 다른 회사의 거래처·계좌로는 기록할 수 없고 입금도 안 보인다', async () => {
    const s = await setup();
    const partnerId = await s.newPartner('가나상사');
    const staff = await t.newMember(s.companyId, 'STAFF');
    await s.pay(partnerId, 1000, {}, staff).expect(201);

    const other = await setup();
    await other.pay(partnerId, 1000).expect(404);
    expect((await other.list()).total).toBe(0);
    const account = { bankName: '국민은행', accountNumber: '1', accountHolder: '남의회사' };
    const res = await other.send('post', '/company/bank-accounts', account).expect(201);
    await s.pay(partnerId, 1000, { bankAccountId: (res.body as { id: string }).id }).expect(404);
  });
});
