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

  it('작성 중이면 계약 수정으로, 진행 중이면 주기 변경으로 바꾼다', async () => {
    const s = await setup();
    const contract = await s.newContract();
    const change = (inspectionMonths: unknown, as = s.token) =>
      s.send('post', `/rental-contracts/${contract.id}/inspection-cycle`, { inspectionMonths }, as);
    await change(3).expect(400);
    const patched = await s.send('patch', `/rental-contracts/${contract.id}`, { inspectionMonths: 2 }).expect(200);
    expect(patched.body).toMatchObject({ inspectionMonths: 2 });
    // 보내지 않으면 그대로 둔다
    const kept = await s.send('patch', `/rental-contracts/${contract.id}`, { memo: '3층' }).expect(200);
    expect(kept.body).toMatchObject({ inspectionMonths: 2 });
    await t.prisma.rentalContract.update({ where: { id: contract.id }, data: { status: 'ACTIVE' } });
    expect((await change(3).expect(201)).body).toMatchObject({ inspectionMonths: 3 });
    expect((await change(null).expect(201)).body).toMatchObject({ inspectionMonths: null });
  });

  it('1~60개월만 받고, 변경은 매니저 이상만, 다른 회사 계약은 404', async () => {
    const s = await setup();
    const contract = await s.newContract();
    await t.prisma.rentalContract.update({ where: { id: contract.id }, data: { status: 'ACTIVE' } });
    const path = `/rental-contracts/${contract.id}/inspection-cycle`;
    for (const inspectionMonths of [0, 61, 1.5, '3', undefined]) {
      await s.send('patch', '/company/inspection-settings', { inspectionMonths }).expect(400);
      await s.send('post', path, { inspectionMonths }).expect(400);
    }
    const staff = await t.newMember(s.companyId, 'STAFF');
    await s.send('patch', '/company/inspection-settings', { inspectionMonths: 3 }, staff).expect(403);
    await s.send('post', path, { inspectionMonths: 3 }, staff).expect(403);
    await call('get', '/company/inspection-settings', staff, s.companyId).expect(200);

    const other = await setup();
    await other.send('post', path, { inspectionMonths: 3 }).expect(404);
  });

  it('점검할 날은 점검하는 계약에만 남고, 1~31일만 받는다', async () => {
    const s = await setup();
    await s.send('patch', '/company/inspection-settings', { inspectionMonths: 3 }).expect(200);
    expect(await s.newContract({ inspectionDay: 15 })).toMatchObject({ inspectionMonths: 3, inspectionDay: 15 });
    expect(await s.newContract({ inspectionMonths: null, inspectionDay: 15 })).toMatchObject({ inspectionDay: null });

    const contract = await s.newContract({ inspectionDay: 15 });
    const path = `/rental-contracts/${contract.id}`;
    const patch = async (body: Body) => (await s.send('patch', path, body).expect(200)).body as Body;
    expect(await patch({ memo: '3층' })).toMatchObject({ inspectionMonths: 3, inspectionDay: 15 });
    expect(await patch({ inspectionMonths: null })).toMatchObject({ inspectionMonths: null, inspectionDay: null });
    expect(await patch({ inspectionDay: 20 })).toMatchObject({ inspectionDay: null });

    await t.prisma.rentalContract.update({ where: { id: contract.id }, data: { status: 'ACTIVE' } });
    const change = (body: Body) => s.send('post', `${path}/inspection-cycle`, body);
    expect((await change({ inspectionMonths: 1, inspectionDay: 31 }).expect(201)).body).toMatchObject({
      inspectionMonths: 1,
      inspectionDay: 31,
    });
    expect((await change({ inspectionMonths: 2 }).expect(201)).body).toMatchObject({ inspectionDay: 31 });
    expect((await change({ inspectionMonths: 2, inspectionDay: null }).expect(201)).body).toMatchObject({
      inspectionMonths: 2,
      inspectionDay: null,
    });
    await change({ inspectionMonths: 2, inspectionDay: 5 }).expect(201);
    expect((await change({ inspectionMonths: null }).expect(201)).body).toMatchObject({ inspectionDay: null });
    for (const inspectionDay of [0, 32, 1.5, '3']) await change({ inspectionMonths: 1, inspectionDay }).expect(400);
  });
});
