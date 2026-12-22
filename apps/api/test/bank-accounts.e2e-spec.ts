import type { CompanyBankAccount } from './../src/generated/prisma/client.js';
import { createCompanyApp, type CompanyApp } from './helpers/company-app.js';

describe('입금 계좌 (e2e)', () => {
  const base = '/company/bank-accounts';
  const kookmin = { bankName: '국민은행', accountNumber: '123-45-678901', accountHolder: '테스트렌탈' };
  const shinhan = { bankName: '신한은행', accountNumber: '110-222-333444', accountHolder: '테스트렌탈' };
  let call: CompanyApp['call'];
  let newCompany: CompanyApp['newCompany'];
  let newMember: CompanyApp['newMember'];
  let close: CompanyApp['close'];

  beforeAll(async () => {
    ({ call, newCompany, newMember, close } = await createCompanyApp());
  });

  afterAll(() => close());

  async function register(token: string, companyId: string, body: object): Promise<CompanyBankAccount> {
    const res = await call('post', base, token, companyId).send(body).expect(201);
    return res.body as CompanyBankAccount;
  }

  async function list(token: string, companyId: string): Promise<CompanyBankAccount[]> {
    const res = await call('get', base, token, companyId).expect(200);
    return res.body as CompanyBankAccount[];
  }

  it('처음 등록한 계좌가 기본 계좌가 되고 다음 계좌는 아니다', async () => {
    const { token, companyId } = await newCompany();
    const first = await register(token, companyId, { ...kookmin, alias: '렌탈료 전용' });
    expect(first).toMatchObject({ ...kookmin, alias: '렌탈료 전용', isPrimary: true, isActive: true });
    const second = await register(token, companyId, shinhan);
    expect(second).toMatchObject({ alias: null, isPrimary: false });
    expect((await list(token, companyId)).map((account) => account.id)).toEqual([first.id, second.id]);
  });

  it('동시에 등록해도 기본 계좌는 하나다', async () => {
    const { token, companyId } = await newCompany();
    await Promise.all([register(token, companyId, kookmin), register(token, companyId, shinhan)]);
    expect((await list(token, companyId)).filter((account) => account.isPrimary)).toHaveLength(1);
  });

  it('같은 은행의 같은 번호는 하이픈이 달라도 409, 은행이나 회사가 다르면 등록된다', async () => {
    const { token, companyId } = await newCompany();
    await register(token, companyId, kookmin);
    await call('post', base, token, companyId)
      .send({ ...kookmin, accountNumber: '12345678901' })
      .expect(409);
    await register(token, companyId, { ...kookmin, bankName: '신한은행' });
    const other = await newCompany();
    await register(other.token, other.companyId, kookmin);
  });

  it.each([
    ['은행이 없음', { bankName: ' ' }],
    ['예금주가 없음', { accountHolder: '' }],
    ['계좌번호에 글자가 있음', { accountNumber: '123-가나다' }],
    ['계좌번호가 하이픈뿐임', { accountNumber: '---' }],
  ])('%s: 400', async (_name, wrong) => {
    const { token, companyId } = await newCompany();
    await call('post', base, token, companyId)
      .send({ ...kookmin, ...wrong })
      .expect(400);
  });

  describe('수정', () => {
    it('보낸 항목만 바꾸고 별칭은 null로 비운다', async () => {
      const { token, companyId } = await newCompany();
      const account = await register(token, companyId, { ...kookmin, alias: '렌탈료 전용' });
      const res = await call('patch', `${base}/${account.id}`, token, companyId)
        .send({ accountHolder: '김대표', alias: null })
        .expect(200);
      expect(res.body).toMatchObject({ ...kookmin, accountHolder: '김대표', alias: null, isPrimary: true });
    });

    it.each([
      { bankName: null },
      { accountNumber: null },
      { accountHolder: ' ' },
      { isPrimary: false },
      { isActive: null },
    ])('%j: 400', async (body) => {
      const { token, companyId } = await newCompany();
      const account = await register(token, companyId, kookmin);
      await call('patch', `${base}/${account.id}`, token, companyId).send(body).expect(400);
    });

    it('이미 등록한 다른 계좌와 같은 번호로 바꾸면 409', async () => {
      const { token, companyId } = await newCompany();
      await register(token, companyId, kookmin);
      const account = await register(token, companyId, shinhan);
      await call('patch', `${base}/${account.id}`, token, companyId).send(kookmin).expect(409);
    });

    it('다른 계좌를 기본으로 정하면 앞의 기본 계좌는 풀린다', async () => {
      const { token, companyId } = await newCompany();
      await register(token, companyId, kookmin);
      const second = await register(token, companyId, shinhan);
      await call('patch', `${base}/${second.id}`, token, companyId).send({ isPrimary: true }).expect(200);
      expect((await list(token, companyId)).map(({ id, isPrimary }) => [id === second.id, isPrimary])).toEqual([
        [true, true],
        [false, false],
      ]);
    });

    it('사용 중지하면 기본 계좌에서 풀리고, 다시 쓰기 전에는 기본으로 정할 수 없다', async () => {
      const { token, companyId } = await newCompany();
      const account = await register(token, companyId, kookmin);
      const path = `${base}/${account.id}`;
      const stopped = await call('patch', path, token, companyId).send({ isActive: false }).expect(200);
      expect(stopped.body).toMatchObject({ isActive: false, isPrimary: false });
      await call('patch', path, token, companyId).send({ isPrimary: true }).expect(409);
      const reused = await call('patch', path, token, companyId).send({ isActive: true, isPrimary: true }).expect(200);
      expect(reused.body).toMatchObject({ isActive: true, isPrimary: true });
    });

    it('직원은 403, 다른 회사 계좌는 404', async () => {
      const a = await newCompany();
      const b = await newCompany();
      const account = await register(b.token, b.companyId, kookmin);
      const staff = await newMember(b.companyId, 'STAFF');
      await call('patch', `${base}/${account.id}`, staff, b.companyId).send({ alias: 'x' }).expect(403);
      await call('patch', `${base}/${account.id}`, a.token, a.companyId).send({ alias: 'x' }).expect(404);
    });
  });

  it('직원은 볼 수 있지만 등록하면 403', async () => {
    const { token, companyId } = await newCompany();
    await register(token, companyId, kookmin);
    const staff = await newMember(companyId, 'STAFF');
    expect(await list(staff, companyId)).toHaveLength(1);
    await call('post', base, staff, companyId).send(shinhan).expect(403);
    const manager = await newMember(companyId, 'MANAGER');
    await register(manager, companyId, shinhan);
  });

  it('다른 회사 계좌는 안 보인다', async () => {
    const a = await newCompany();
    const b = await newCompany();
    await register(b.token, b.companyId, kookmin);
    expect(await list(a.token, a.companyId)).toEqual([]);
  });
});
