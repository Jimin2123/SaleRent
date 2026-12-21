import { createCompanyApp, type CompanyApp } from './helpers/company-app.js';

describe('자산 상태 변경·이력·정정 (e2e)', () => {
  let t: CompanyApp;
  let call: CompanyApp['call'];

  interface History {
    id: string;
    fromStatus: string | null;
    toStatus: string;
    reason: string | null;
    revertsId: string | null;
    actorMember: { user: { name: string } };
  }

  // 회사와 대기 상태 자산 하나를 만든다
  async function setup() {
    const company = await t.newCompany();
    const { token, companyId } = company;
    const category = await call('post', '/product-categories', token, companyId).send({ name: '복합기' }).expect(201);
    const product = await call('post', '/products', token, companyId)
      .send({
        name: '컬러 복합기',
        categoryId: (category.body as { id: string }).id,
        productType: 'EQUIPMENT',
        trackingType: 'SERIAL',
        unit: 'DEVICE',
        isRentable: true,
      })
      .expect(201);
    const asset = await call('post', '/assets', token, companyId)
      .send({ productId: (product.body as { id: string }).id })
      .expect(201);
    return { ...company, assetId: (asset.body as { id: string }).id };
  }

  function changeStatus(token: string, companyId: string, assetId: string, body: Record<string, unknown>) {
    return call('post', `/assets/${assetId}/status`, token, companyId).send(body);
  }

  async function histories(token: string, companyId: string, assetId: string) {
    const res = await call('get', `/assets/${assetId}/histories`, token, companyId).expect(200);
    return res.body as History[];
  }

  beforeAll(async () => {
    t = await createCompanyApp();
    ({ call } = t);
  });

  afterAll(async () => {
    await t.close();
  });

  describe('상태 변경', () => {
    it('대기 → 점검중 → 대기로 바꾸고, 이력이 최신순으로 쌓인다', async () => {
      const { token, companyId, assetId } = await setup();
      const res = await changeStatus(token, companyId, assetId, { status: 'INSPECTING', reason: ' 토너 누수 ' }).expect(
        201,
      );
      expect(res.body).toMatchObject({
        id: assetId,
        status: 'INSPECTING',
        product: { id: expect.any(String) as string },
      });
      await changeStatus(token, companyId, assetId, { status: 'AVAILABLE' }).expect(201);

      const list = await histories(token, companyId, assetId);
      expect(list).toMatchObject([
        { fromStatus: 'INSPECTING', toStatus: 'AVAILABLE', reason: null, actorMember: { user: { name: '김대표' } } },
        { fromStatus: 'AVAILABLE', toStatus: 'INSPECTING', reason: '토너 누수' },
        { fromStatus: null, toStatus: 'AVAILABLE', reason: '최초 등록' },
      ]);
    });

    it('같은 상태나 직접 바꿀 수 없는 상태는 400', async () => {
      const { token, companyId, assetId } = await setup();
      await changeStatus(token, companyId, assetId, { status: 'AVAILABLE' }).expect(400);
      await changeStatus(token, companyId, assetId, { status: 'RENTED' }).expect(400);
      await changeStatus(token, companyId, assetId, { status: 'SOLD' }).expect(400);
    });

    it('폐기는 매니저 이상만, 폐기한 자산은 더 바꿀 수 없다', async () => {
      const { companyId, assetId } = await setup();
      const staff = await t.newMember(companyId, 'STAFF');
      const manager = await t.newMember(companyId, 'MANAGER');
      await changeStatus(staff, companyId, assetId, { status: 'INSPECTING' }).expect(201);
      await changeStatus(staff, companyId, assetId, { status: 'DISPOSED' }).expect(403);
      await changeStatus(manager, companyId, assetId, { status: 'DISPOSED', reason: '수리 불가' }).expect(201);
      await changeStatus(manager, companyId, assetId, { status: 'AVAILABLE' }).expect(400);
    });

    it('동시에 바꿔도 하나만 성공하고 자산 상태와 마지막 이력이 맞다', async () => {
      const { token, companyId, assetId } = await setup();
      const results = await Promise.all(
        Array.from({ length: 5 }, () => changeStatus(token, companyId, assetId, { status: 'INSPECTING' })),
      );
      expect(results.map((r) => r.status).sort()).toEqual([201, 400, 400, 400, 400]);
      const asset = await t.prisma.asset.findUniqueOrThrow({ where: { id: assetId } });
      const [latest] = await histories(token, companyId, assetId);
      expect(asset.status).toBe('INSPECTING');
      expect(latest).toMatchObject({ toStatus: 'INSPECTING' });
    });
  });

  describe('정정', () => {
    it('마지막 직접 변경을 되돌리고 되돌린 줄을 새로 남긴다', async () => {
      const { token, companyId, assetId } = await setup();
      await changeStatus(token, companyId, assetId, { status: 'DISPOSED' }).expect(201);
      const [disposal] = await histories(token, companyId, assetId);

      const res = await call('post', `/assets/${assetId}/histories/${disposal.id}/revert`, token, companyId)
        .send({ reason: '다른 장비를 잘못 고름' })
        .expect(201);
      expect(res.body).toMatchObject({ status: 'AVAILABLE' });

      const list = await histories(token, companyId, assetId);
      expect(list).toHaveLength(3);
      expect(list[0]).toMatchObject({
        fromStatus: 'DISPOSED',
        toStatus: 'AVAILABLE',
        revertsId: disposal.id,
        reason: '다른 장비를 잘못 고름',
      });
      expect(list[1]).toMatchObject({ id: disposal.id, revertedBy: { id: list[0].id } });
    });

    it('최초 등록, 마지막이 아닌 변경, 이미 정정한 변경, 정정한 줄은 400', async () => {
      const { token, companyId, assetId } = await setup();
      const revert = (historyId: string) =>
        call('post', `/assets/${assetId}/histories/${historyId}/revert`, token, companyId).send({});

      const [created] = await histories(token, companyId, assetId);
      await revert(created.id).expect(400);

      await changeStatus(token, companyId, assetId, { status: 'INSPECTING' }).expect(201);
      const [first] = await histories(token, companyId, assetId);
      await changeStatus(token, companyId, assetId, { status: 'AVAILABLE' }).expect(201);
      await revert(first.id).expect(400);

      const [second] = await histories(token, companyId, assetId);
      await revert(second.id).expect(201);
      const [correction] = await histories(token, companyId, assetId);
      await revert(correction.id).expect(400);
    });

    it('직원은 정정할 수 없다 (403)', async () => {
      const { token, companyId, assetId } = await setup();
      await changeStatus(token, companyId, assetId, { status: 'INSPECTING' }).expect(201);
      const [latest] = await histories(token, companyId, assetId);
      const staff = await t.newMember(companyId, 'STAFF');
      await call('post', `/assets/${assetId}/histories/${latest.id}/revert`, staff, companyId).send({}).expect(403);
    });
  });

  it('다른 회사 자산의 상태·이력은 404', async () => {
    const a = await setup();
    const b = await setup();
    const [history] = await histories(b.token, b.companyId, b.assetId);
    await changeStatus(a.token, a.companyId, b.assetId, { status: 'INSPECTING' }).expect(404);
    await call('get', `/assets/${b.assetId}/histories`, a.token, a.companyId).expect(404);
    await call('post', `/assets/${b.assetId}/histories/${history.id}/revert`, a.token, a.companyId)
      .send({})
      .expect(404);
    // 내 자산 주소에 남의 이력 id를 붙여도 404
    await call('post', `/assets/${a.assetId}/histories/${history.id}/revert`, a.token, a.companyId)
      .send({})
      .expect(404);
  });
});
