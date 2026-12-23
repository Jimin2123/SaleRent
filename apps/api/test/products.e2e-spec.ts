import { createCompanyApp, type CompanyApp } from './helpers/company-app.js';

describe('품목 (e2e)', () => {
  let t: CompanyApp;
  let call: CompanyApp['call'];

  type Body = Record<string, unknown>;

  async function newCompanyWithCategory() {
    const company = await t.newCompany();
    const res = await call('post', '/product-categories', company.token, company.companyId)
      .send({ name: '복합기' })
      .expect(201);
    return { ...company, categoryId: (res.body as { id: string }).id };
  }

  function machine(categoryId: string, extra: Body = {}): Body {
    return {
      name: '컬러 복합기',
      categoryId,
      productType: 'EQUIPMENT',
      trackingType: 'SERIAL',
      unit: 'DEVICE',
      isRentable: true,
      ...extra,
    };
  }

  async function createProduct(token: string, companyId: string, body: Body) {
    const res = await call('post', '/products', token, companyId).send(body).expect(201);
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
    it('품목을 만들고 분류를 함께 돌려준다', async () => {
      const { token, companyId, categoryId } = await newCompanyWithCategory();
      const product = await createProduct(token, companyId, machine(categoryId, { spec: 'A3 / 35ppm' }));
      expect(product).toMatchObject({
        name: '컬러 복합기',
        unit: 'DEVICE',
        isRentable: true,
        isSellable: false,
        status: 'ACTIVE',
        spec: 'A3 / 35ppm',
        category: { id: categoryId, name: '복합기', parent: null },
      });
    });

    it('최종매입단가를 적고, 고치고, 비울 수 있다', async () => {
      const { token, companyId, categoryId } = await newCompanyWithCategory();
      const { id, ...created } = await createProduct(
        token,
        companyId,
        machine(categoryId, { lastPurchasePrice: 900_000 }),
      );
      expect(created).toMatchObject({ lastPurchasePrice: 900_000 });
      const patch = (lastPurchasePrice: number | null) =>
        call('patch', `/products/${id}`, token, companyId).send({ lastPurchasePrice });
      expect((await patch(0).expect(200)).body).toMatchObject({ lastPurchasePrice: 0 });
      expect((await patch(null).expect(200)).body).toMatchObject({ lastPurchasePrice: null });
      await patch(-1).expect(400);
      await patch(1.5).expect(400);
    });

    it.each([
      ['서비스인데 실물이 있음', { productType: 'SERVICE', trackingType: 'SERIAL' }],
      ['장비인데 실물 없음', { trackingType: 'NONE' }],
      ['렌탈인데 수량 관리', { trackingType: 'QUANTITY' }],
      ['렌탈도 판매도 아님', { isRentable: false, isSellable: false }],
    ])('%s이면 400', async (_, extra) => {
      const { token, companyId, categoryId } = await newCompanyWithCategory();
      await call('post', '/products', token, companyId).send(machine(categoryId, extra)).expect(400);
    });

    it('소모품은 수량으로, 서비스는 실물 없이 판매 품목으로 만들 수 있다', async () => {
      const { token, companyId, categoryId } = await newCompanyWithCategory();
      await createProduct(token, companyId, {
        ...machine(categoryId, { productType: 'CONSUMABLE', trackingType: 'QUANTITY' }),
        isRentable: false,
        isSellable: true,
        unit: 'PIECE',
      });
      await createProduct(token, companyId, {
        ...machine(categoryId, { productType: 'SERVICE', trackingType: 'NONE' }),
        isRentable: false,
        isSellable: true,
        unit: 'TIME',
        defaultSalePrice: 30000,
      });
    });

    it('단위는 목록에서 고르고, 보내지 않으면 대(DEVICE)', async () => {
      const { token, companyId, categoryId } = await newCompanyWithCategory();
      const { unit: _unit, ...withoutUnit } = machine(categoryId);
      expect(await createProduct(token, companyId, withoutUnit)).toMatchObject({ unit: 'DEVICE' });
      expect(await createProduct(token, companyId, machine(categoryId, { unit: 'BOX' }))).toMatchObject({
        unit: 'BOX',
      });
      for (const unit of ['대', '', null]) {
        await call('post', '/products', token, companyId).send(machine(categoryId, { unit })).expect(400);
      }
      // 코드는 없앤 항목이라 보내면 400
      await call('post', '/products', token, companyId)
        .send(machine(categoryId, { code: 'MFP-1' }))
        .expect(400);
    });

    it('다른 회사 분류면 404, 사용 중지한 분류면 400', async () => {
      const a = await newCompanyWithCategory();
      const b = await newCompanyWithCategory();
      await call('post', '/products', a.token, a.companyId).send(machine(b.categoryId)).expect(404);
      await call('patch', `/product-categories/${a.categoryId}`, a.token, a.companyId)
        .send({ isActive: false })
        .expect(200);
      await call('post', '/products', a.token, a.companyId).send(machine(a.categoryId)).expect(400);
    });

    it('직원도 등록할 수 있다', async () => {
      const { companyId, categoryId } = await newCompanyWithCategory();
      const staff = await t.newMember(companyId, 'STAFF');
      await createProduct(staff, companyId, machine(categoryId));
    });
  });

  describe('목록·상세', () => {
    it('검색하고, 대분류로 거르면 중분류 품목도 나온다', async () => {
      const { token, companyId, categoryId } = await newCompanyWithCategory();
      const res = await call('post', '/product-categories', token, companyId)
        .send({ name: '컬러', parentId: categoryId })
        .expect(201);
      const colorId = (res.body as { id: string }).id;
      const other = await call('post', '/product-categories', token, companyId).send({ name: '토너' }).expect(201);
      await createProduct(token, companyId, machine(categoryId, { name: '흑백 복합기', spec: 'MFP-1' }));
      await createProduct(token, companyId, machine(colorId, { name: '컬러 복합기', spec: 'MFP-2' }));
      await createProduct(token, companyId, {
        ...machine((other.body as { id: string }).id, { name: '토너' }),
        trackingType: 'QUANTITY',
        productType: 'CONSUMABLE',
        isRentable: false,
        isSellable: true,
      });

      const byTop = await call('get', `/products?categoryId=${categoryId}`, token, companyId).expect(200);
      expect(byTop.body).toMatchObject({ total: 2 });
      const byMid = await call('get', `/products?categoryId=${colorId}`, token, companyId).expect(200);
      expect(byMid.body).toMatchObject({
        total: 1,
        items: [{ name: '컬러 복합기', category: { name: '컬러', parent: { name: '복합기' } } }],
      });
      const byQ = await call('get', `/products?q=mfp-&categoryId=${categoryId}`, token, companyId).expect(200);
      expect(byQ.body).toMatchObject({ total: 2 });
      const byType = await call('get', '/products?productType=CONSUMABLE', token, companyId).expect(200);
      expect(byType.body).toMatchObject({ total: 1, items: [{ name: '토너' }] });
    });

    it('다른 회사 품목은 목록에 없고 상세·수정·상태 변경은 404', async () => {
      const a = await newCompanyWithCategory();
      const b = await newCompanyWithCategory();
      const other = await createProduct(b.token, b.companyId, machine(b.categoryId));
      const list = await call('get', '/products', a.token, a.companyId).expect(200);
      expect(list.body).toMatchObject({ total: 0 });
      await call('get', `/products/${other.id}`, a.token, a.companyId).expect(404);
      await call('patch', `/products/${other.id}`, a.token, a.companyId).send({ name: 'x' }).expect(404);
      await call('patch', `/products/${other.id}/status`, a.token, a.companyId)
        .send({ status: 'DISCONTINUED' })
        .expect(404);
    });
  });

  describe('수정·단종', () => {
    it('보낸 항목만 바꾸고 규격은 비울 수 있다', async () => {
      const { token, companyId, categoryId } = await newCompanyWithCategory();
      const product = await createProduct(token, companyId, machine(categoryId, { spec: 'A3' }));
      const res = await call('patch', `/products/${product.id}`, token, companyId)
        .send({ name: '컬러 복합기 신형', spec: null, isSellable: true, defaultSalePrice: 1500000 })
        .expect(200);
      expect(res.body).toMatchObject({
        name: '컬러 복합기 신형',
        spec: null,
        isRentable: true,
        isSellable: true,
      });
      const changed = await call('patch', `/products/${product.id}`, token, companyId)
        .send({ unit: 'SET' })
        .expect(200);
      expect(changed.body).toMatchObject({ unit: 'SET' });
      await call('patch', `/products/${product.id}`, token, companyId).send({ unit: null }).expect(400);
    });

    it('규칙에 어긋나게 바꾸면 400', async () => {
      const { token, companyId, categoryId } = await newCompanyWithCategory();
      const product = await createProduct(token, companyId, machine(categoryId));
      await call('patch', `/products/${product.id}`, token, companyId).send({ isRentable: false }).expect(400);
      await call('patch', `/products/${product.id}`, token, companyId).send({ name: null }).expect(400);
    });

    it('자산이 생긴 품목은 관리 방식을 바꿀 수 없다', async () => {
      const { token, companyId, categoryId } = await newCompanyWithCategory();
      const product = await createProduct(token, companyId, machine(categoryId));
      const body = { trackingType: 'QUANTITY', isRentable: false, isSellable: true };
      await t.prisma.asset.create({ data: { companyId, productId: product.id, assetNo: 'PR-0001' } });
      await call('patch', `/products/${product.id}`, token, companyId).send(body).expect(400);
    });

    it('자산이 없으면 관리 방식을 바꿀 수 있다', async () => {
      const { token, companyId, categoryId } = await newCompanyWithCategory();
      const product = await createProduct(token, companyId, machine(categoryId));
      const res = await call('patch', `/products/${product.id}`, token, companyId)
        .send({ trackingType: 'QUANTITY', isRentable: false, isSellable: true })
        .expect(200);
      expect(res.body).toMatchObject({ trackingType: 'QUANTITY' });
    });

    it('단종·다시 판매는 매니저 이상만', async () => {
      const { token, companyId, categoryId } = await newCompanyWithCategory();
      const product = await createProduct(token, companyId, machine(categoryId));
      const staff = await t.newMember(companyId, 'STAFF');
      const manager = await t.newMember(companyId, 'MANAGER');
      await call('patch', `/products/${product.id}/status`, staff, companyId)
        .send({ status: 'DISCONTINUED' })
        .expect(403);
      const res = await call('patch', `/products/${product.id}/status`, manager, companyId)
        .send({ status: 'DISCONTINUED' })
        .expect(200);
      expect(res.body).toMatchObject({ status: 'DISCONTINUED' });
      await call('patch', `/products/${product.id}/status`, token, companyId).send({ status: 'ACTIVE' }).expect(200);
    });
  });
});
