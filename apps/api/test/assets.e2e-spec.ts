import { createCompanyApp, type CompanyApp } from './helpers/company-app.js';

describe('자산 (e2e)', () => {
  let t: CompanyApp;
  let call: CompanyApp['call'];

  type Body = Record<string, unknown>;

  // 회사와 렌탈 장비 품목 하나를 만든다
  async function setup() {
    const company = await t.newCompany();
    const { token, companyId } = company;
    const category = await call('post', '/product-categories', token, companyId).send({ name: '복합기' }).expect(201);
    const categoryId = (category.body as { id: string }).id;
    const product = await call('post', '/products', token, companyId)
      .send({
        name: '컬러 복합기',
        categoryId,
        productType: 'EQUIPMENT',
        trackingType: 'SERIAL',
        unit: 'DEVICE',
        isRentable: true,
      })
      .expect(201);
    return { ...company, categoryId, productId: (product.body as { id: string }).id };
  }

  async function createAsset(token: string, companyId: string, body: Body) {
    const res = await call('post', '/assets', token, companyId).send(body).expect(201);
    return res.body as { id: string } & Body;
  }

  beforeAll(async () => {
    t = await createCompanyApp();
    ({ call } = t);
  });

  afterAll(async () => {
    await t.close();
  });

  describe('등록', () => {
    it('관리번호를 비우면 AS-00001부터 차례로 만들고, 최초 등록 이력을 남긴다', async () => {
      const { token, companyId, productId, memberId } = await setup();
      const first = await createAsset(token, companyId, { productId });
      const second = await createAsset(token, companyId, { productId, serialNo: '' });
      expect(first).toMatchObject({
        assetNo: 'AS-00001',
        status: 'AVAILABLE',
        serialNo: null,
        product: { id: productId, name: '컬러 복합기' },
      });
      expect(second).toMatchObject({ assetNo: 'AS-00002', serialNo: null });

      const histories = await t.prisma.assetStatusHistory.findMany({ where: { assetId: first.id } });
      expect(histories).toMatchObject([
        { fromStatus: null, toStatus: 'AVAILABLE', sourceType: 'MANUAL', actorMemberId: memberId },
      ]);
    });

    it('직접 넣은 다른 형식의 번호는 자동 번호에 영향이 없다', async () => {
      const { token, companyId, productId } = await setup();
      await createAsset(token, companyId, { productId, assetNo: 'PR-0012' });
      await createAsset(token, companyId, { productId, assetNo: 'AS-00007' });
      const auto = await createAsset(token, companyId, { productId });
      expect(auto).toMatchObject({ assetNo: 'AS-00008' });
    });

    it('매입가를 적으면 품목의 최종매입단가가 바뀐다. 더 나중에 산 장비가 있으면 그대로다', async () => {
      const { token, companyId, productId } = await setup();
      const lastPrice = async () =>
        (await t.prisma.product.findUniqueOrThrow({ where: { id: productId } })).lastPurchasePrice;
      await createAsset(token, companyId, { productId });
      expect(await lastPrice()).toBeNull();
      await createAsset(token, companyId, { productId, purchasePrice: 2_000_000, purchasedAt: '2026-05-01' });
      expect(await lastPrice()).toBe(2_000_000);
      await createAsset(token, companyId, { productId, purchasePrice: 1_000_000, purchasedAt: '2024-05-01' });
      expect(await lastPrice()).toBe(2_000_000);
      await createAsset(token, companyId, { productId, purchasePrice: 2_100_000 });
      expect(await lastPrice()).toBe(2_100_000);
    });

    it('기초 등록: 매입 정보와 사양을 넣고 점검중으로 시작할 수 있다', async () => {
      const { token, companyId, productId } = await setup();
      const partner = await call('post', '/partners', token, companyId)
        .send({ partyType: 'BUSINESS', name: '한빛사무기', isSupplier: true })
        .expect(201);
      const partnerId = (partner.body as { id: string }).id;
      const asset = await createAsset(token, companyId, {
        productId,
        serialNo: ' SN-001 ',
        status: 'INSPECTING',
        specs: { 카운터: 12000 },
        purchasedAt: '2025-03-02',
        purchasePrice: 2500000,
        purchasedFromPartnerId: partnerId,
      });
      expect(asset).toMatchObject({
        serialNo: 'SN-001',
        status: 'INSPECTING',
        specs: { 카운터: 12000 },
        purchasedAt: '2025-03-02T00:00:00.000Z',
        purchasePrice: 2500000,
        purchasedFromPartner: { id: partnerId, name: '한빛사무기' },
      });
    });

    it('임대중·판매완료로는 시작할 수 없다 (400)', async () => {
      const { token, companyId, productId } = await setup();
      await call('post', '/assets', token, companyId).send({ productId, status: 'RENTED' }).expect(400);
    });

    it('관리번호가 겹치거나, 같은 품목에 시리얼이 겹치면 409', async () => {
      const { token, companyId, productId } = await setup();
      await createAsset(token, companyId, { productId, assetNo: 'PR-1', serialNo: 'SN-1' });
      await call('post', '/assets', token, companyId).send({ productId, assetNo: 'PR-1' }).expect(409);
      await call('post', '/assets', token, companyId).send({ productId, serialNo: 'SN-1' }).expect(409);
    });

    it('수량 품목이나 단종 품목은 400', async () => {
      const { token, companyId, categoryId, productId } = await setup();
      const consumable = await call('post', '/products', token, companyId)
        .send({
          name: '토너',
          categoryId,
          productType: 'CONSUMABLE',
          trackingType: 'QUANTITY',
          unit: 'PIECE',
          isSellable: true,
        })
        .expect(201);
      await call('post', '/assets', token, companyId)
        .send({ productId: (consumable.body as { id: string }).id })
        .expect(400);
      await call('patch', `/products/${productId}/status`, token, companyId)
        .send({ status: 'DISCONTINUED' })
        .expect(200);
      await call('post', '/assets', token, companyId).send({ productId }).expect(400);
    });

    it('다른 회사 품목은 404, 다른 회사 거래처를 매입처로 주면 400', async () => {
      const a = await setup();
      const b = await setup();
      await call('post', '/assets', a.token, a.companyId).send({ productId: b.productId }).expect(404);
      const partner = await call('post', '/partners', b.token, b.companyId)
        .send({ partyType: 'BUSINESS', name: '남의 거래처', isSupplier: true })
        .expect(201);
      await call('post', '/assets', a.token, a.companyId)
        .send({ productId: a.productId, purchasedFromPartnerId: (partner.body as { id: string }).id })
        .expect(400);
    });

    it('직원도 등록할 수 있다', async () => {
      const { companyId, productId } = await setup();
      const staff = await t.newMember(companyId, 'STAFF');
      await createAsset(staff, companyId, { productId });
    });
  });

  describe('목록·상세·수정', () => {
    it('관리번호·시리얼·품목으로 찾고 상태로 거른다', async () => {
      const { token, companyId, productId } = await setup();
      await createAsset(token, companyId, { productId, serialNo: 'ABC-123' });
      await createAsset(token, companyId, { productId, status: 'INSPECTING' });

      const all = await call('get', '/assets', token, companyId).expect(200);
      expect(all.body).toMatchObject({ total: 2, items: [{ assetNo: 'AS-00001' }, { assetNo: 'AS-00002' }] });
      const bySerial = await call('get', '/assets?q=abc', token, companyId).expect(200);
      expect(bySerial.body).toMatchObject({ total: 1, items: [{ serialNo: 'ABC-123' }] });
      const byProduct = await call('get', '/assets?q=컬러', token, companyId).expect(200);
      expect(byProduct.body).toMatchObject({ total: 2 });
      const byStatus = await call('get', '/assets?status=INSPECTING', token, companyId).expect(200);
      expect(byStatus.body).toMatchObject({ total: 1, items: [{ assetNo: 'AS-00002' }] });
    });

    it('rentable이면 렌탈 품목의 자산만, 판매·폐기한 것은 빼고 보인다', async () => {
      const { token, companyId, categoryId, productId } = await setup();
      const saleOnly = await call('post', '/products', token, companyId)
        .send({
          name: '판매용 프린터',
          categoryId,
          productType: 'EQUIPMENT',
          trackingType: 'SERIAL',
          unit: 'DEVICE',
          isSellable: true,
        })
        .expect(201);
      const rentable = await createAsset(token, companyId, { productId });
      const disposed = await createAsset(token, companyId, { productId });
      await createAsset(token, companyId, { productId: (saleOnly.body as { id: string }).id });
      await t.prisma.asset.update({ where: { id: disposed.id }, data: { status: 'DISPOSED' } });

      const res = await call('get', '/assets?rentable=true&q=AS', token, companyId).expect(200);
      expect(res.body).toMatchObject({ total: 1, items: [{ id: rentable.id }] });
      await call('get', '/assets?rentable=false', token, companyId).expect(400);
    });

    it('보낸 항목만 바꾸고, 비울 수 있는 값은 null로 비운다', async () => {
      const { token, companyId, productId } = await setup();
      const asset = await createAsset(token, companyId, {
        productId,
        serialNo: 'SN-1',
        specs: { 메모리: '2GB' },
        purchasedAt: '2025-01-01',
      });
      const res = await call('patch', `/assets/${asset.id}`, token, companyId)
        .send({ assetNo: 'PR-0001', serialNo: null, specs: null, purchasedAt: null, memo: '창고 보관' })
        .expect(200);
      expect(res.body).toMatchObject({
        assetNo: 'PR-0001',
        serialNo: null,
        specs: null,
        purchasedAt: null,
        memo: '창고 보관',
        status: 'AVAILABLE',
      });
      await call('patch', `/assets/${asset.id}`, token, companyId).send({ assetNo: ' ' }).expect(400);
      await call('patch', `/assets/${asset.id}`, token, companyId).send({ status: 'DISPOSED' }).expect(400);
    });

    it('다른 회사 자산은 목록에 없고 상세·수정은 404', async () => {
      const a = await setup();
      const b = await setup();
      const other = await createAsset(b.token, b.companyId, { productId: b.productId });
      const list = await call('get', '/assets', a.token, a.companyId).expect(200);
      expect(list.body).toMatchObject({ total: 0 });
      await call('get', `/assets/${other.id}`, a.token, a.companyId).expect(404);
      await call('patch', `/assets/${other.id}`, a.token, a.companyId).send({ memo: 'x' }).expect(404);
    });
  });
});
