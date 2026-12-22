import { createCompanyApp, type CompanyApp } from './helpers/company-app.js';

describe('렌탈 계약 (e2e)', () => {
  let t: CompanyApp;
  let call: CompanyApp['call'];

  type Body = Record<string, unknown>;
  type Created = { id: string } & Body;

  async function post(path: string, token: string, companyId: string, body: Body) {
    const res = await call('post', path, token, companyId).send(body).expect(201);
    return res.body as Created;
  }

  // 회사, 매출 거래처(장소 하나), 렌탈 품목, 장비 두 대를 만든다
  async function setup() {
    const company = await t.newCompany();
    const { token, companyId } = company;
    const make = (path: string, body: Body) => post(path, token, companyId, body);
    const category = await make('/product-categories', { name: '복합기' });
    const product = await make('/products', {
      name: '컬러 복합기',
      categoryId: category.id,
      productType: 'EQUIPMENT',
      trackingType: 'SERIAL',
      unit: 'DEVICE',
      isRentable: true,
    });
    const partner = await make('/partners', {
      partyType: 'BUSINESS',
      name: '서윤치과',
      defaultPaymentMethod: 'CMS',
      defaultPaymentDay: 25,
    });
    const site = await make(`/partners/${partner.id}/sites`, { name: '접수처' });
    const asset1 = await make('/assets', { productId: product.id, serialNo: 'SN-100' });
    const asset2 = await make('/assets', { productId: product.id });
    const body = {
      partnerId: partner.id,
      startDate: '2027-01-01',
      endDate: '2029-12-31',
      items: [
        {
          assetId: asset1.id,
          siteId: site.id,
          monthlyFee: 80000,
          monoIncluded: 3000,
          monoUnitFee: 10,
          colorIncluded: 500,
          colorUnitFee: 100,
        },
      ] as Body[],
    };
    return { ...company, make, category, product, partner, site, asset1, asset2, body };
  }

  beforeAll(async () => {
    t = await createCompanyApp();
    ({ call } = t);
  });

  afterAll(async () => {
    await t.close();
  });

  describe('등록', () => {
    it('작성 중으로 시작하고, 결제 조건은 거래처 기본값을 쓰고, 자산 상태는 그대로 둔다', async () => {
      const s = await setup();
      const contract = await s.make('/rental-contracts', {
        ...s.body,
        deposit: 300000,
        items: [...s.body.items, { assetId: s.asset2.id, monthlyFee: 50000 }],
      });
      expect(contract).toMatchObject({
        contractNo: 'RC-000001',
        status: 'DRAFT',
        startDate: '2027-01-01T00:00:00.000Z',
        endDate: '2029-12-31T00:00:00.000Z',
        paymentMethod: 'CMS',
        paymentDay: 25,
        deposit: 300000,
        allowanceMethod: 'PER_ASSET',
        partner: { id: s.partner.id, name: '서윤치과' },
        items: [
          {
            asset: { id: s.asset1.id, assetNo: 'AS-00001', status: 'AVAILABLE', product: { name: '컬러 복합기' } },
            site: { id: s.site.id, name: '접수처' },
            monthlyFee: 80000,
            monoIncluded: 3000,
            monoUnitFee: 10,
            colorIncluded: 500,
            colorUnitFee: 100,
          },
          { asset: { id: s.asset2.id }, site: null, monthlyFee: 50000, monoIncluded: null, colorUnitFee: null },
        ],
      });
    });

    it('결제 조건을 직접 넣거나 null로 비울 수 있고, 직원도 등록할 수 있다', async () => {
      const s = await setup();
      const staff = await t.newMember(s.companyId, 'STAFF');
      const contract = await post('/rental-contracts', staff, s.companyId, {
        ...s.body,
        paymentMethod: 'BANK_TRANSFER',
        paymentDay: null,
      });
      expect(contract).toMatchObject({ paymentMethod: 'BANK_TRANSFER', paymentDay: null, deposit: 0 });
    });

    it('동시에 등록해도 계약번호가 겹치지 않는다', async () => {
      const s = await setup();
      const contracts = await Promise.all(Array.from({ length: 8 }, () => s.make('/rental-contracts', s.body)));
      expect(contracts.map((c) => c.contractNo).sort()).toEqual(
        Array.from({ length: 8 }, (_, i) => `RC-00000${i + 1}`),
      );
    });

    it('잘못된 기간·날짜·요금·장비 목록은 400', async () => {
      const s = await setup();
      const item = { assetId: s.asset1.id, monthlyFee: 1000 };
      const invalid: Body[] = [
        { endDate: '2026-12-31' },
        { startDate: '2027-02-31' },
        { deposit: null },
        { allowanceMethod: null },
        { deposit: -1 },
        { paymentDay: 32 },
        { items: [] },
        { items: [item, item] },
        { items: [null] },
        { items: [{ ...item, monthlyFee: -1 }] },
        { items: [{ ...item, monoIncluded: 1000 }] },
        { items: [{ ...item, colorUnitFee: 100 }] },
      ];
      for (const override of invalid) {
        await call('post', '/rental-contracts', s.token, s.companyId)
          .send({ ...s.body, ...override })
          .expect(400);
      }
    });

    it('거래중지·매입 전용 거래처는 400', async () => {
      const s = await setup();
      const supplier = await s.make('/partners', {
        partyType: 'BUSINESS',
        name: '매입처',
        isSupplier: true,
        isCustomer: false,
      });
      const send = (partnerId: string) =>
        call('post', '/rental-contracts', s.token, s.companyId).send({
          ...s.body,
          partnerId,
          items: [{ assetId: s.asset1.id, monthlyFee: 1000 }],
        });
      await send(supplier.id).expect(400);
      await t.prisma.partner.update({ where: { id: s.partner.id }, data: { status: 'SUSPENDED' } });
      await send(s.partner.id).expect(400);
    });

    it('렌탈하지 않는 품목, 판매·폐기한 장비, 다른 거래처나 사용하지 않는 장소는 400', async () => {
      const s = await setup();
      const saleOnly = await s.make('/products', {
        name: '판매용 프린터',
        categoryId: s.category.id,
        productType: 'EQUIPMENT',
        trackingType: 'SERIAL',
        unit: 'DEVICE',
        isSellable: true,
      });
      const saleAsset = await s.make('/assets', { productId: saleOnly.id });
      const other = await s.make('/partners', { partyType: 'BUSINESS', name: '다른 거래처' });
      const otherSite = await s.make(`/partners/${other.id}/sites`, { name: '본관' });
      const send = (item: Body) =>
        call('post', '/rental-contracts', s.token, s.companyId).send({
          ...s.body,
          items: [{ monthlyFee: 1000, ...item }],
        });

      await send({ assetId: saleAsset.id }).expect(400);
      await send({ assetId: s.asset1.id, siteId: otherSite.id }).expect(400);
      await t.prisma.partnerSite.update({ where: { id: s.site.id }, data: { isActive: false } });
      await send({ assetId: s.asset1.id, siteId: s.site.id }).expect(400);
      for (const status of ['SOLD', 'DISPOSED'] as const) {
        await t.prisma.asset.update({ where: { id: s.asset1.id }, data: { status } });
        await send({ assetId: s.asset1.id }).expect(400);
      }
    });

    it('다른 회사 거래처·장비로 계약하면 404', async () => {
      const a = await setup();
      const b = await setup();
      const item = { assetId: a.asset1.id, monthlyFee: 1000 };
      const send = (body: Body) => call('post', '/rental-contracts', a.token, a.companyId).send({ ...a.body, ...body });
      await send({ partnerId: b.partner.id, items: [item] }).expect(404);
      await send({ items: [{ ...item, assetId: b.asset1.id }] }).expect(404);
    });
  });

  describe('기본 매수 계산 방식', () => {
    const fees = { monthlyFee: 50000, monoIncluded: 1000, monoUnitFee: 10 };

    it('합산으로 등록할 수 있고, 장비마다 초과 단가가 다르면 400', async () => {
      const s = await setup();
      const items = [
        { ...fees, assetId: s.asset1.id, colorIncluded: 100, colorUnitFee: 100 },
        { ...fees, assetId: s.asset2.id },
      ];
      const contract = await s.make('/rental-contracts', { ...s.body, allowanceMethod: 'POOLED', items });
      expect(contract).toMatchObject({ allowanceMethod: 'POOLED' });
      await call('post', '/rental-contracts', s.token, s.companyId)
        .send({ ...s.body, allowanceMethod: 'POOLED', items: [items[0], { ...items[1], monoUnitFee: 12 }] })
        .expect(400);
    });

    it('장비별이면 단가가 달라도 되고, 합산으로 바꿀 때나 합산 계약의 장비를 바꿀 때 단가를 확인한다', async () => {
      const s = await setup();
      const items = [
        { ...fees, assetId: s.asset1.id },
        { ...fees, assetId: s.asset2.id, monoUnitFee: 12 },
      ];
      const { id } = await s.make('/rental-contracts', { ...s.body, items });
      const patch = (body: Body) => call('patch', `/rental-contracts/${id}`, s.token, s.companyId).send(body);
      await patch({ allowanceMethod: 'POOLED' }).expect(400);
      const same = items.map((item) => ({ ...item, monoUnitFee: 10 }));
      const res = await patch({ allowanceMethod: 'POOLED', items: same }).expect(200);
      expect(res.body).toMatchObject({ allowanceMethod: 'POOLED' });
      await patch({ items }).expect(400);
    });
  });

  describe('목록·상세', () => {
    it('최근 계약부터 보여 주고 계약번호·거래처·장비로 찾고 상태·거래처로 거른다', async () => {
      const s = await setup();
      const first = await s.make('/rental-contracts', {
        ...s.body,
        items: [...s.body.items, { assetId: s.asset2.id, monthlyFee: 50000 }],
      });
      const other = await s.make('/partners', { partyType: 'BUSINESS', name: '동해물산' });
      const second = await s.make('/rental-contracts', {
        ...s.body,
        partnerId: other.id,
        items: [{ assetId: s.asset2.id, monthlyFee: 50000 }],
      });
      await call('post', `/rental-contracts/${second.id}/cancel`, s.token, s.companyId).expect(201);

      const ids = async (query: string) => {
        const res = await call('get', `/rental-contracts?${query}`, s.token, s.companyId).expect(200);
        const body = res.body as { items: Created[]; total: number };
        expect(body.total).toBe(body.items.length);
        return body.items.map((c) => c.id);
      };
      expect(await ids('')).toEqual([second.id, first.id]);
      expect(await ids('q=rc-000001')).toEqual([first.id]);
      expect(await ids(`q=${encodeURIComponent('동해')}`)).toEqual([second.id]);
      expect(await ids('q=sn-100')).toEqual([first.id]);
      expect(await ids('q=AS-00002')).toEqual([second.id, first.id]);
      expect(await ids('status=CANCELED')).toEqual([second.id]);
      expect(await ids(`partnerId=${s.partner.id}`)).toEqual([first.id]);

      const res = await call('get', '/rental-contracts?q=sn-100', s.token, s.companyId).expect(200);
      expect(res.body).toMatchObject({
        items: [{ partner: { name: '서윤치과' }, itemCount: 2, monthlyFeeTotal: 130000 }],
      });
    });

    it('다른 회사 계약은 목록에 없고 상세·수정·취소는 404', async () => {
      const a = await setup();
      const b = await setup();
      const { id } = await b.make('/rental-contracts', b.body);
      const list = await call('get', '/rental-contracts', a.token, a.companyId).expect(200);
      expect(list.body).toMatchObject({ total: 0, items: [] });
      await call('get', `/rental-contracts/${id}`, a.token, a.companyId).expect(404);
      await call('patch', `/rental-contracts/${id}`, a.token, a.companyId).send({ memo: 'x' }).expect(404);
      await call('post', `/rental-contracts/${id}/cancel`, a.token, a.companyId).expect(404);
    });
  });

  describe('수정·취소', () => {
    it('보낸 항목만 바꾸고, 장비 목록은 보내면 통째로 바꾼다', async () => {
      const s = await setup();
      const { id } = await s.make('/rental-contracts', s.body);
      const patch = (body: Body) => call('patch', `/rental-contracts/${id}`, s.token, s.companyId).send(body);

      const memo = await patch({ memo: '3년 약정', paymentDay: null }).expect(200);
      expect(memo.body).toMatchObject({
        memo: '3년 약정',
        paymentDay: null,
        paymentMethod: 'CMS',
        startDate: '2027-01-01T00:00:00.000Z',
        items: [{ asset: { id: s.asset1.id }, monthlyFee: 80000 }],
      });

      const items = await patch({ items: [{ assetId: s.asset2.id, monthlyFee: 60000 }] }).expect(200);
      expect((items.body as { items: Body[] }).items).toHaveLength(1);
      expect(items.body).toMatchObject({ items: [{ asset: { id: s.asset2.id }, monthlyFee: 60000, site: null }] });

      await patch({ endDate: '2026-12-31' }).expect(400);
      await patch({ startDate: null }).expect(400);
      await patch({ items: null }).expect(400);
      await patch({ status: 'ACTIVE' }).expect(400);
    });

    it('거래처를 바꾸려면 장비 목록도 함께 보내야 한다', async () => {
      const s = await setup();
      const { id } = await s.make('/rental-contracts', s.body);
      const other = await s.make('/partners', { partyType: 'BUSINESS', name: '동해물산' });
      const patch = (body: Body) => call('patch', `/rental-contracts/${id}`, s.token, s.companyId).send(body);
      await patch({ partnerId: other.id }).expect(400);
      await patch({ partnerId: other.id, items: s.body.items }).expect(400);
      const res = await patch({
        partnerId: other.id,
        items: [{ assetId: s.asset1.id, monthlyFee: 70000 }],
      }).expect(200);
      expect(res.body).toMatchObject({ partner: { id: other.id }, items: [{ monthlyFee: 70000 }] });
    });

    it('취소하거나 진행 중인 계약은 고치거나 취소할 수 없다', async () => {
      const s = await setup();
      const { id } = await s.make('/rental-contracts', s.body);
      const canceled = await call('post', `/rental-contracts/${id}/cancel`, s.token, s.companyId).expect(201);
      expect(canceled.body).toMatchObject({ status: 'CANCELED' });
      const blocked = async () => {
        await call('patch', `/rental-contracts/${id}`, s.token, s.companyId).send({ memo: 'x' }).expect(400);
        await call('post', `/rental-contracts/${id}/cancel`, s.token, s.companyId).expect(400);
      };
      await blocked();
      await t.prisma.rentalContract.update({ where: { id }, data: { status: 'ACTIVE' } });
      await blocked();
    });
  });
});
