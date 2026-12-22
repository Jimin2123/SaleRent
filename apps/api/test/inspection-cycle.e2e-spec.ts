import { createCompanyApp, type CompanyApp } from './helpers/company-app.js';

describe('정기점검 주기 (e2e)', () => {
  let t: CompanyApp;
  let call: CompanyApp['call'];

  type Body = Record<string, unknown>;
  type Created = { id: string } & Body;

  beforeAll(async () => {
    t = await createCompanyApp();
    ({ call } = t);
  });

  afterAll(() => t.close());

  async function setup() {
    const company = await t.newCompany();
    const { token, companyId } = company;
    const send = (method: 'post' | 'patch', path: string, body: Body, as = token) =>
      call(method, path, as, companyId).send(body);
    const make = async (path: string, body: Body) => (await send('post', path, body).expect(201)).body as Created;
    const category = await make('/product-categories', { name: '복합기' });
    const product = await make('/products', {
      name: '컬러 복합기',
      categoryId: category.id,
      productType: 'EQUIPMENT',
      trackingType: 'SERIAL',
      unit: 'DEVICE',
      isRentable: true,
    });
    const partner = await make('/partners', { partyType: 'BUSINESS', name: '서윤치과' });
    const newContract = async (body: Body = {}) => {
      const asset = await make('/assets', { productId: product.id });
      return make('/rental-contracts', {
        partnerId: partner.id,
        startDate: '2026-10-01',
        endDate: '2029-09-30',
        items: [{ assetId: asset.id, monthlyFee: 80000 }],
        ...body,
      });
    };
    return { ...company, send, newContract };
  }

  it('회사 기본값을 새 계약에 채우고, 이미 있는 계약은 바꾸지 않는다', async () => {
    const s = await setup();
    const settings = async () =>
      (await call('get', '/company/inspection-settings', s.token, s.companyId).expect(200)).body as Body;
    expect(await settings()).toEqual({ inspectionMonths: null });
    const before = await s.newContract();
    await s.send('patch', '/company/inspection-settings', { inspectionMonths: 3 }).expect(200);
    expect(await settings()).toEqual({ inspectionMonths: 3 });

    const after = await s.newContract();
    const chosen = await s.newContract({ inspectionMonths: 6 });
    const none = await s.newContract({ inspectionMonths: null });
    expect([before, after, chosen, none].map((contract) => contract.inspectionMonths)).toEqual([null, 3, 6, null]);
    const current = await call('get', `/rental-contracts/${before.id}`, s.token, s.companyId).expect(200);
    expect(current.body).toMatchObject({ inspectionMonths: null });

    await s.send('patch', '/company/inspection-settings', { inspectionMonths: null }).expect(200);
    expect(await settings()).toEqual({ inspectionMonths: null });
  });

  it('1~60개월만 받고, 변경은 매니저 이상만', async () => {
    const s = await setup();
    for (const inspectionMonths of [0, 61, 1.5, '3', undefined]) {
      await s.send('patch', '/company/inspection-settings', { inspectionMonths }).expect(400);
    }
    const staff = await t.newMember(s.companyId, 'STAFF');
    await s.send('patch', '/company/inspection-settings', { inspectionMonths: 3 }, staff).expect(403);
    await call('get', '/company/inspection-settings', staff, s.companyId).expect(200);
  });
});
