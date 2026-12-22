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
      expect(await ids(`assetId=${s.asset1.id}`)).toEqual([first.id]);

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

  describe('출고 이후', () => {
    // 1번 장비는 흑백·컬러를 검침하고, 2번 장비는 검침하지 않는 계약
    async function setupContract() {
      const s = await setup();
      const contract = await s.make('/rental-contracts', {
        ...s.body,
        items: [...s.body.items, { assetId: s.asset2.id, monthlyFee: 50000 }],
      });
      const [item1, item2] = contract.items as Created[];
      const send = (path: string, body: Body, token = s.token) =>
        call('post', `/rental-contracts/${contract.id}${path}`, token, s.companyId).send(body);
      const status = async (assetId: string) =>
        (await t.prisma.asset.findUniqueOrThrow({ where: { id: assetId } })).status;
      const out = { date: '2026-12-01', items: [{ itemId: item1.id, mono: 100, color: 20 }] };
      return { ...s, contract, item1, item2, send, status, out };
    }

    it('일부만 출고하면 그 장비만 임대중이 되고 계약은 진행 중이 되며 이력이 남는다', async () => {
      const s = await setupContract();
      const staff = await t.newMember(s.companyId, 'STAFF');
      const res = await s.send('/dispatch', s.out, staff).expect(201);
      expect(res.body).toMatchObject({
        status: 'ACTIVE',
        items: [
          {
            id: s.item1.id,
            dispatchedAt: '2026-12-01T00:00:00.000Z',
            monoStart: 100,
            colorStart: 20,
            returnedAt: null,
            asset: { status: 'RENTED' },
          },
          { id: s.item2.id, dispatchedAt: null, monoStart: null, asset: { status: 'AVAILABLE' } },
        ],
      });
      const histories = await call('get', `/assets/${s.asset1.id}/histories`, s.token, s.companyId).expect(200);
      expect((histories.body as Body[])[0]).toMatchObject({
        fromStatus: 'AVAILABLE',
        toStatus: 'RENTED',
        sourceType: 'RENTAL_CONTRACT',
        sourceId: s.contract.id,
      });
      // 나머지는 나중에 출고할 수 있고, 이미 나간 장비는 다시 출고할 수 없다
      await s.send('/dispatch', { date: '2026-12-02', items: [{ itemId: s.item2.id }] }).expect(201);
      await s.send('/dispatch', s.out).expect(400);
    });

    it('카운터가 빠지거나 남거나, 앞으로의 날짜거나, 계약에 없는 장비면 아무것도 바꾸지 않는다', async () => {
      const s = await setupContract();
      const second = { itemId: s.item2.id };
      const invalid: Body[] = [
        { ...s.out, items: [second, { itemId: s.item1.id, mono: 100 }] },
        { ...s.out, items: [{ ...second, mono: 1 }] },
        { ...s.out, items: [{ itemId: s.item1.id, mono: -1, color: 0 }] },
        { ...s.out, date: '2999-01-01' },
        { ...s.out, date: '2026-02-31' },
        { ...s.out, items: [] },
        { ...s.out, items: [second, second] },
      ];
      for (const body of invalid) await s.send('/dispatch', body).expect(400);
      await s.send('/dispatch', { ...s.out, items: [second, { itemId: s.asset1.id }] }).expect(404);
      expect(await s.status(s.asset1.id)).toBe('AVAILABLE');
      expect(await s.status(s.asset2.id)).toBe('AVAILABLE');
      const contract = await call('get', `/rental-contracts/${s.contract.id}`, s.token, s.companyId).expect(200);
      expect(contract.body).toMatchObject({ status: 'DRAFT', items: [{ dispatchedAt: null }, { dispatchedAt: null }] });
    });

    it('대기 중이 아닌 장비나 취소한 계약은 출고할 수 없다', async () => {
      const s = await setupContract();
      await call('post', `/assets/${s.asset1.id}/status`, s.token, s.companyId)
        .send({ status: 'INSPECTING' })
        .expect(201);
      await s.send('/dispatch', s.out).expect(400);
      await s.send('/cancel', {}).expect(201);
      await s.send('/dispatch', { ...s.out, items: [{ itemId: s.item2.id }] }).expect(400);
    });

    it('같은 장비를 두 계약에서 동시에 출고하면 하나만 된다', async () => {
      const s = await setupContract();
      const other = await s.make('/rental-contracts', s.body);
      const [otherItem] = other.items as Created[];
      const results = await Promise.all([
        s.send('/dispatch', s.out),
        call('post', `/rental-contracts/${other.id}/dispatch`, s.token, s.companyId).send({
          ...s.out,
          items: [{ itemId: otherItem.id, mono: 100, color: 20 }],
        }),
      ]);
      expect(results.map((res) => res.status).sort()).toEqual([201, 400]);
    });

    it('반납하면 점검중이 되고 계약은 진행 중으로 남으며 목록 합계에서 빠진다', async () => {
      const s = await setupContract();
      const back = (body: Body) =>
        s.send('/return', { date: '2026-12-10', items: [{ itemId: s.item1.id, mono: 500, color: 20, ...body }] });
      await back({}).expect(400); // 출고 전
      await s.send('/dispatch', s.out).expect(201);
      await back({ mono: 99 }).expect(400);
      await back({ color: null }).expect(400);
      await s
        .send('/return', { date: '2026-11-30', items: [{ itemId: s.item1.id, mono: 500, color: 20 }] })
        .expect(400);
      const res = await back({}).expect(201);
      expect(res.body).toMatchObject({
        status: 'ACTIVE',
        items: [
          { returnedAt: '2026-12-10T00:00:00.000Z', monoEnd: 500, colorEnd: 20, asset: { status: 'INSPECTING' } },
          { returnedAt: null },
        ],
      });
      await back({}).expect(400);
      const list = await call('get', '/rental-contracts', s.token, s.companyId).expect(200);
      expect(list.body).toMatchObject({ items: [{ itemCount: 1, monthlyFeeTotal: 50000 }] });
    });

    it('교체하면 앞 장비는 반납되고 새 장비가 같은 장소와 요금으로 바로 다음 줄에 나간다', async () => {
      const s = await setupContract();
      await s.send('/dispatch', s.out).expect(201);
      const asset3 = await s.make('/assets', { productId: s.product.id });
      const path = `/items/${s.item1.id}/replace`;
      const body = {
        date: '2026-12-10',
        assetId: asset3.id,
        returned: { mono: 500, color: 30 },
        dispatched: { mono: 7, color: 0 },
        reason: '정착기 고장',
      };
      await s.send(path, { ...body, assetId: s.asset1.id }).expect(400);
      // 새 장비 쪽이 잘못되면 앞 장비의 반납도 남지 않는다
      await s.send(path, { ...body, dispatched: { mono: 7 } }).expect(400);
      expect(await s.status(s.asset1.id)).toBe('RENTED');

      const res = await s.send(path, body).expect(201);
      const items = (res.body as { items: Created[] }).items;
      expect(items).toHaveLength(3);
      expect(items).toMatchObject([
        { id: s.item1.id, monoEnd: 500, colorEnd: 30, asset: { status: 'INSPECTING' } },
        {
          replacesId: s.item1.id,
          dispatchedAt: '2026-12-10T00:00:00.000Z',
          returnedAt: null,
          monoStart: 7,
          colorStart: 0,
          monthlyFee: 80000,
          monoIncluded: 3000,
          monoUnitFee: 10,
          colorIncluded: 500,
          colorUnitFee: 100,
          site: { id: s.site.id },
          asset: { id: asset3.id, status: 'RENTED' },
        },
        { id: s.item2.id },
      ]);
      await s.send(path, body).expect(400);
      // 교체로 나간 장비는 출고를 취소할 수 없다
      await s.send(`/items/${items[1].id}/cancel-dispatch`, {}).expect(400);
    });

    it('먼저 반납한 장비 대신 나중에 다른 장비를 같은 장소와 요금으로 내보낸다', async () => {
      const s = await setupContract();
      await s.send('/dispatch', s.out).expect(201);
      await s
        .send('/return', { date: '2026-12-10', items: [{ itemId: s.item1.id, mono: 500, color: 30 }] })
        .expect(201);
      const asset3 = await s.make('/assets', { productId: s.product.id });
      const path = `/items/${s.item1.id}/replace`;
      const body = { date: '2026-12-12', assetId: asset3.id, dispatched: { mono: 7, color: 0 } };
      await s.send(path, { ...body, returned: { mono: 500, color: 30 } }).expect(400);
      await s.send(path, { ...body, date: '2026-12-09' }).expect(400);
      // 점검 중인 장비는 아직 나갈 수 없다
      await s.send(path, { ...body, assetId: s.asset1.id }).expect(400);
      await t.prisma.rentalContract.update({
        where: { id: s.contract.id },
        data: { status: 'ENDED', endedAt: new Date() },
      });
      await s.send(path, body).expect(400);
      await t.prisma.rentalContract.update({
        where: { id: s.contract.id },
        data: { status: 'ACTIVE', endedAt: null },
      });

      const res = await s.send(path, body).expect(201);
      expect((res.body as { items: Created[] }).items).toMatchObject([
        { id: s.item1.id, returnedAt: '2026-12-10T00:00:00.000Z', monoEnd: 500, asset: { status: 'INSPECTING' } },
        {
          replacesId: s.item1.id,
          dispatchedAt: '2026-12-12T00:00:00.000Z',
          monoStart: 7,
          monthlyFee: 80000,
          site: { id: s.site.id },
          asset: { id: asset3.id, status: 'RENTED' },
        },
        { id: s.item2.id },
      ]);
      // 한 장비는 한 번만 대신할 수 있다
      const asset4 = await s.make('/assets', { productId: s.product.id });
      await s.send(path, { ...body, assetId: asset4.id }).expect(400);
      expect(await s.status(asset4.id)).toBe('AVAILABLE');
    });

    it('수리를 마친 같은 장비를 다시 내보낼 수 있고, 나가 있는 장비의 교체에는 반납 카운터가 필요하다', async () => {
      const s = await setupContract();
      await s.send('/dispatch', s.out).expect(201);
      const path = `/items/${s.item1.id}/replace`;
      const body = { date: '2026-12-12', assetId: s.asset2.id, dispatched: { mono: 500, color: 30 } };
      await s.send(path, body).expect(400);
      expect(await s.status(s.asset1.id)).toBe('RENTED');
      await s
        .send('/return', { date: '2026-12-10', items: [{ itemId: s.item1.id, mono: 500, color: 30 }] })
        .expect(201);
      await call('post', `/assets/${s.asset1.id}/status`, s.token, s.companyId)
        .send({ status: 'AVAILABLE' })
        .expect(201);
      await s.send(path, { ...body, assetId: s.asset1.id }).expect(201);
      expect(await s.status(s.asset1.id)).toBe('RENTED');
    });

    it('출고 취소는 매니저부터 할 수 있고, 나간 장비가 없으면 계약이 다시 작성 중이 된다', async () => {
      const s = await setupContract();
      const staff = await t.newMember(s.companyId, 'STAFF');
      const manager = await t.newMember(s.companyId, 'MANAGER');
      await s.send('/dispatch', { ...s.out, items: [...s.out.items, { itemId: s.item2.id }] }).expect(201);
      const cancel = (itemId: string, token: string) =>
        s.send(`/items/${itemId}/cancel-dispatch`, { reason: '잘못 고름' }, token);
      await cancel(s.item1.id, staff).expect(403);
      const first = await cancel(s.item1.id, manager).expect(201);
      expect(first.body).toMatchObject({
        status: 'ACTIVE',
        items: [{ dispatchedAt: null, monoStart: null, colorStart: null, asset: { status: 'AVAILABLE' } }, {}],
      });
      const second = await cancel(s.item2.id, manager).expect(201);
      expect(second.body).toMatchObject({ status: 'DRAFT' });
      await cancel(s.item2.id, manager).expect(400);
      // 이력은 지우지 않고 되돌린 줄이 남는다
      const histories = await call('get', `/assets/${s.asset1.id}/histories`, s.token, s.companyId).expect(200);
      const [reverted, dispatched] = histories.body as Created[];
      expect(reverted).toMatchObject({
        toStatus: 'AVAILABLE',
        revertsId: dispatched.id,
        reason: '출고 취소: 잘못 고름',
      });
      await s.send('/dispatch', s.out).expect(201);
    });

    it('다른 회사 계약은 404, 다른 회사 장비로 교체하면 404', async () => {
      const a = await setupContract();
      const b = await setupContract();
      await b.send('/dispatch', b.out).expect(201);
      const replace = { date: '2026-12-10', returned: { mono: 500, color: 30 }, dispatched: { mono: 0, color: 0 } };
      const other = (path: string, body: Body) =>
        call('post', `/rental-contracts/${b.contract.id}${path}`, a.token, a.companyId).send(body).expect(404);
      await other('/dispatch', { ...b.out, items: [{ itemId: b.item2.id }] });
      await other('/return', b.out);
      await other(`/items/${b.item1.id}/replace`, { ...replace, assetId: a.asset2.id });
      await other(`/items/${b.item1.id}/cancel-dispatch`, {});
      await b.send(`/items/${b.item1.id}/replace`, { ...replace, assetId: a.asset2.id }).expect(404);
      expect(await b.status(b.asset1.id)).toBe('RENTED');
    });

    describe('해지', () => {
      it('일부만 해지하면 계약이 계속되고, 모두 해지하면 회수하면서 종료된다', async () => {
        const s = await setupContract();
        const item1 = { itemId: s.item1.id, mono: 500, color: 30 };
        await s.send('/terminate', { date: '2026-12-10', items: [item1] }).expect(400); // 작성 중
        await s.send('/dispatch', s.out).expect(201);
        // 출고하지 않은 장비는 카운터 없이 뺀다
        await s.send('/terminate', { date: '2026-12-10', items: [{ itemId: s.item2.id, mono: 1 }] }).expect(400);
        const part = await s.send('/terminate', { date: '2026-12-10', items: [{ itemId: s.item2.id }] }).expect(201);
        expect(part.body).toMatchObject({
          status: 'ACTIVE',
          endedAt: null,
          items: [{ terminatedAt: null }, { terminatedAt: '2026-12-10T00:00:00.000Z', returnedAt: null }],
        });
        await s.send('/dispatch', { date: '2026-12-11', items: [{ itemId: s.item2.id }] }).expect(400);
        const list = await call('get', '/rental-contracts', s.token, s.companyId).expect(200);
        expect(list.body).toMatchObject({ items: [{ itemCount: 1, monthlyFeeTotal: 80000 }] });

        await s.send('/terminate', { date: '2026-12-20', items: [{ itemId: s.item1.id, mono: 500 }] }).expect(400);
        const all = await s.send('/terminate', { date: '2026-12-20', items: [item1], reason: '폐업' }).expect(201);
        expect(all.body).toMatchObject({
          status: 'ENDED',
          endedAt: '2026-12-20T00:00:00.000Z',
          endReason: '폐업',
          items: [
            {
              returnedAt: '2026-12-20T00:00:00.000Z',
              terminatedAt: '2026-12-20T00:00:00.000Z',
              monoEnd: 500,
              asset: { status: 'INSPECTING' },
            },
            {},
          ],
        });
        await s.send('/terminate', { date: '2026-12-20', items: [item1] }).expect(400);
      });

      it('먼저 회수한 장비도 해지할 수 있고, 해지한 장비는 대신할 수 없다', async () => {
        const s = await setupContract();
        await s.send('/dispatch', { ...s.out, items: [...s.out.items, { itemId: s.item2.id }] }).expect(201);
        await s
          .send('/return', { date: '2026-12-10', items: [{ itemId: s.item1.id, mono: 500, color: 30 }] })
          .expect(201);
        const terminate = (date: string) => s.send('/terminate', { date, items: [{ itemId: s.item1.id }] });
        await terminate('2026-12-09').expect(400);
        const res = await terminate('2026-12-12').expect(201);
        expect(res.body).toMatchObject({
          status: 'ACTIVE',
          items: [{ returnedAt: '2026-12-10T00:00:00.000Z', terminatedAt: '2026-12-12T00:00:00.000Z' }, {}],
        });
        const asset3 = await s.make('/assets', { productId: s.product.id });
        await s
          .send(`/items/${s.item1.id}/replace`, {
            date: '2026-12-13',
            assetId: asset3.id,
            dispatched: { mono: 0, color: 0 },
          })
          .expect(400);
      });
    });

    describe('연장', () => {
      it('진행 중인 계약의 만기일만 뒤로 미룬다', async () => {
        const s = await setupContract();
        await s.send('/extend', { endDate: '2030-12-31' }).expect(400); // 작성 중
        await s.send('/dispatch', s.out).expect(201);
        await s.send('/extend', { endDate: '2029-12-31' }).expect(400);
        const res = await s.send('/extend', { endDate: '2030-12-31' }).expect(201);
        expect(res.body).toMatchObject({ status: 'ACTIVE', endDate: '2030-12-31T00:00:00.000Z' });
      });
    });

    describe('재계약', () => {
      const renewFee = { monthlyFee: 70000, monoIncluded: 2000, monoUnitFee: 12 };

      it('계속 쓰는 장비는 반납 없이 넘어오고, 이전 계약에 남은 장비가 없으면 종료된다', async () => {
        const s = await setupContract();
        await s.send('/dispatch', { ...s.out, items: [...s.out.items, { itemId: s.item2.id }] }).expect(201);
        // 1번 장비는 컬러 검침을 빼고 계속 쓰고, 2번 장비 대신 3번 장비를 쓴다
        const asset3 = await s.make('/assets', { productId: s.product.id });
        const renewal = await s.make('/rental-contracts', {
          ...s.body,
          renewedFromId: s.contract.id,
          items: [
            { assetId: s.asset1.id, ...renewFee },
            { assetId: asset3.id, monthlyFee: 40000 },
          ],
        });
        const [kept, added] = renewal.items as Created[];
        expect(renewal).toMatchObject({
          status: 'DRAFT',
          renewedFrom: { id: s.contract.id, contractNo: 'RC-000001' },
          items: [
            {
              carryOver: { dispatchedAt: expect.any(String), monoStart: 100, colorStart: 20, lastReading: null },
              carriedIn: false,
            },
            { carryOver: null },
          ],
        });

        const dispatch = (items: Body[]) =>
          call('post', `/rental-contracts/${renewal.id}/dispatch`, s.token, s.companyId).send({
            date: '2026-12-20',
            items,
          });
        // 이전 계약에서 검침하던 색도 끝 카운터가 있어야 한다
        await dispatch([{ itemId: kept.id, mono: 900 }]).expect(400);
        await dispatch([{ itemId: kept.id, mono: 99, color: 50 }]).expect(400);
        const res = await dispatch([{ itemId: kept.id, mono: 900, color: 50 }, { itemId: added.id }]).expect(201);
        expect(res.body).toMatchObject({
          status: 'ACTIVE',
          items: [
            {
              monoStart: 900,
              colorStart: null,
              returnedAt: null,
              carryOver: null,
              carriedIn: true,
              asset: { status: 'RENTED' },
            },
            { carriedIn: false, asset: { status: 'RENTED' } },
          ],
        });
        // 2번 장비가 남아 있어 이전 계약은 아직 진행 중이다
        const old = await call('get', `/rental-contracts/${s.contract.id}`, s.token, s.companyId).expect(200);
        expect(old.body).toMatchObject({
          status: 'ACTIVE',
          renewedTo: { id: renewal.id, contractNo: 'RC-000002' },
          items: [
            { monoEnd: 900, colorEnd: 50, terminatedAt: '2026-12-20T00:00:00.000Z', carriedOut: true },
            { returnedAt: null, carriedOut: false },
          ],
        });
        const ended = await s.send('/terminate', { date: '2026-12-20', items: [{ itemId: s.item2.id }] }).expect(201);
        expect(ended.body).toMatchObject({ status: 'ENDED' });
        // 넘어온 장비는 이 계약에서 출고한 것이 아니라 출고를 취소할 수 없다
        await call('post', `/rental-contracts/${renewal.id}/items/${kept.id}/cancel-dispatch`, s.token, s.companyId)
          .send({})
          .expect(400);
      });

      it('장비를 모두 넘기면 이전 계약이 재계약으로 종료된다', async () => {
        const s = await setupContract();
        await s.send('/dispatch', s.out).expect(201);
        const renewal = await s.make('/rental-contracts', {
          ...s.body,
          renewedFromId: s.contract.id,
          items: [{ assetId: s.asset1.id, ...renewFee }],
        });
        const [item] = renewal.items as Created[];
        await call('post', `/rental-contracts/${renewal.id}/dispatch`, s.token, s.companyId)
          .send({ date: '2026-12-20', items: [{ itemId: item.id, mono: 900, color: 50 }] })
          .expect(201);
        const old = await call('get', `/rental-contracts/${s.contract.id}`, s.token, s.companyId).expect(200);
        expect(old.body).toMatchObject({
          status: 'ENDED',
          endedAt: '2026-12-20T00:00:00.000Z',
          endReason: '재계약',
        });
      });

      it('작성 중인 계약, 다른 거래처, 두 번째 재계약은 안 되고, 재계약을 취소하면 다시 할 수 있다', async () => {
        const s = await setupContract();
        const renew = (body: Body = {}) =>
          call('post', '/rental-contracts', s.token, s.companyId).send({
            ...s.body,
            renewedFromId: s.contract.id,
            ...body,
          });
        await renew().expect(400);
        await s.send('/dispatch', s.out).expect(201);
        const other = await s.make('/partners', { partyType: 'BUSINESS', name: '동해물산' });
        const items = [{ assetId: s.asset1.id, monthlyFee: 1000 }];
        await renew({ partnerId: other.id, items }).expect(400);
        const results = await Promise.all([renew(), renew()]);
        expect(results.map((res) => res.status).sort()).toEqual([201, 400]);
        const id = (results.find((res) => res.status === 201)?.body as Created | undefined)?.id;
        await call('patch', `/rental-contracts/${id}`, s.token, s.companyId)
          .send({ partnerId: other.id, items })
          .expect(400);
        await call('post', `/rental-contracts/${id}/cancel`, s.token, s.companyId).expect(201);
        await renew().expect(201);
      });
    });

    describe('요금 변경', () => {
      // 이번 달에서 n달 뒤 (YYYY-MM, 한국 시간)
      const month = (n: number) => {
        const [y, m] = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' }).split('-').map(Number);
        return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
      };
      const fee = { monthlyFee: 90000, monoIncluded: 2000, monoUnitFee: 11, colorIncluded: 400, colorUnitFee: 90 };

      it('적용 월부터 바뀌고 이전 요금이 남으며, 교체한 장비도 이어받는다', async () => {
        const s = await setupContract();
        const change = (effectiveMonth: string, body: Body = {}) =>
          s.send('/fees', { effectiveMonth, items: [{ itemId: s.item1.id, ...fee, ...body }] });
        await change(month(0)).expect(400); // 작성 중
        await s.send('/dispatch', s.out).expect(201);
        await change(month(-1)).expect(400);
        await change('2027-13').expect(400);
        await change(month(1), { monoUnitFee: null }).expect(400);
        // 검침하는 색은 바꿀 수 없다
        await change(month(1), { colorIncluded: null, colorUnitFee: null }).expect(400);

        const next = await change(month(1)).expect(201);
        expect(next.body).toMatchObject({ items: [{ monthlyFee: 80000 }, { monthlyFee: 50000 }] });
        // 같은 달을 다시 정하면 덮어쓴다
        await change(month(1), { monthlyFee: 95000 }).expect(201);
        const now = await change(month(0)).expect(201);
        expect(now.body).toMatchObject({
          items: [
            {
              monthlyFee: 90000,
              monoIncluded: 2000,
              fees: [
                { effectiveMonth: null, monthlyFee: 80000, monoIncluded: 3000 },
                { effectiveMonth: `${month(0)}-01T00:00:00.000Z`, monthlyFee: 90000 },
                { effectiveMonth: `${month(1)}-01T00:00:00.000Z`, monthlyFee: 95000 },
              ],
            },
            { monthlyFee: 50000 },
          ],
        });
        const list = await call('get', '/rental-contracts', s.token, s.companyId).expect(200);
        expect(list.body).toMatchObject({ items: [{ monthlyFeeTotal: 140000 }] });

        const asset3 = await s.make('/assets', { productId: s.product.id });
        const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' });
        const replaced = await s
          .send(`/items/${s.item1.id}/replace`, {
            date: today,
            assetId: asset3.id,
            returned: { mono: 500, color: 30 },
            dispatched: { mono: 0, color: 0 },
          })
          .expect(201);
        expect((replaced.body as { items: Body[] }).items[1]).toMatchObject({
          monthlyFee: 90000,
          fees: [{ effectiveMonth: null, monthlyFee: 90000 }, { monthlyFee: 95000 }],
        });
        // 이미 교체한 줄의 요금은 바꿀 수 없다
        await change(month(1)).expect(404);
      });

      it('합산 계약은 바뀌는 달마다 초과 단가가 모두 같아야 한다', async () => {
        const s = await setup();
        const base = { monthlyFee: 50000, monoIncluded: 1000, monoUnitFee: 10 };
        const contract = await s.make('/rental-contracts', {
          ...s.body,
          allowanceMethod: 'POOLED',
          items: [
            { ...base, assetId: s.asset1.id },
            { ...base, assetId: s.asset2.id },
          ],
        });
        const [item1, item2] = contract.items as Created[];
        const send = (path: string, body: Body) =>
          call('post', `/rental-contracts/${contract.id}${path}`, s.token, s.companyId).send(body);
        await send('/dispatch', { date: '2026-12-01', items: [{ itemId: item1.id, mono: 0 }] }).expect(201);
        const change = (n: number, items: Body[]) => send('/fees', { effectiveMonth: month(n), items });
        const raised = { ...base, monoUnitFee: 12 };
        await change(1, [{ itemId: item1.id, ...raised }]).expect(400);
        await change(1, [
          { itemId: item1.id, ...raised },
          { itemId: item2.id, ...raised },
        ]).expect(201);
        // 다음 달에 바뀔 단가와도 맞아야 한다
        await change(2, [{ itemId: item1.id, ...base }]).expect(400);
      });
    });

    it('해지·연장·요금 변경은 매니저부터이고, 다른 회사 계약은 404', async () => {
      const a = await setupContract();
      const b = await setupContract();
      await b.send('/dispatch', b.out).expect(201);
      const staff = await t.newMember(b.companyId, 'STAFF');
      const requests: [string, Body][] = [
        ['/terminate', { date: '2026-12-20', items: [{ itemId: b.item1.id, mono: 500, color: 30 }] }],
        ['/extend', { endDate: '2031-12-31' }],
        ['/fees', { effectiveMonth: '2999-01', items: [{ itemId: b.item2.id, monthlyFee: 1 }] }],
      ];
      for (const [path, body] of requests) {
        await b.send(path, body, staff).expect(403);
        await call('post', `/rental-contracts/${b.contract.id}${path}`, a.token, a.companyId).send(body).expect(404);
      }
      await call('post', '/rental-contracts', a.token, a.companyId)
        .send({ ...a.body, renewedFromId: b.contract.id })
        .expect(404);
    });
  });
});
