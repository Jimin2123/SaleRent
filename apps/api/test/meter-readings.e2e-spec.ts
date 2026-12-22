import type { MeterReadingLine, MeterReadingList } from './../src/interfaces/meter-reading.interface.js';
import { createCompanyApp, type CompanyApp } from './helpers/company-app.js';

describe('월 검침 (e2e)', () => {
  let t: CompanyApp;
  let call: CompanyApp['call'];

  type Body = Record<string, unknown>;
  type Created = { id: string } & Body;

  beforeAll(async () => {
    t = await createCompanyApp();
    ({ call } = t);
  });

  afterAll(async () => {
    await t.close();
  });

  // 10월 5일에 세 대가 나간 계약. 1번은 흑백·컬러, 2번은 흑백만, 3번은 검침하지 않는다
  async function setup() {
    const company = await t.newCompany();
    const { token, companyId } = company;
    const make = async (path: string, body: Body, status = 201) => {
      const res = await call('post', path, token, companyId).send(body).expect(status);
      return res.body as Created;
    };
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
    const site = await make(`/partners/${partner.id}/sites`, { name: '접수처' });
    const newAsset = (serialNo: string) => make('/assets', { productId: product.id, serialNo });
    const assets = [await newAsset('SN-1'), await newAsset('SN-2'), await newAsset('SN-3')];
    const mono = { monoIncluded: 3000, monoUnitFee: 10 };
    const contract = await make('/rental-contracts', {
      partnerId: partner.id,
      startDate: '2026-10-01',
      endDate: '2029-09-30',
      items: [
        { assetId: assets[0].id, siteId: site.id, monthlyFee: 80000, ...mono, colorIncluded: 500, colorUnitFee: 100 },
        { assetId: assets[1].id, monthlyFee: 50000, ...mono },
        { assetId: assets[2].id, monthlyFee: 30000 },
      ],
    });
    const [item1, item2, item3] = contract.items as Created[];
    const move = (path: string, body: Body, status = 201) =>
      make(`/rental-contracts/${contract.id}${path}`, body, status);
    await move('/dispatch', {
      date: '2026-10-05',
      items: [{ itemId: item1.id, mono: 100, color: 20 }, { itemId: item2.id, mono: 0 }, { itemId: item3.id }],
    });
    const save = (month: string, readOn: string, items: Body[], as = token) =>
      call('post', '/meter-readings', as, companyId).send({ month, readOn, items });
    const list = async (query: string, as = token) =>
      (await call('get', `/meter-readings?${query}`, as, companyId).expect(200)).body as MeterReadingList;
    const ids = (result: MeterReadingList) => result.items.map((line) => line.itemId);
    const line = async (month: string, itemId: string) =>
      (await list(`month=${month}`)).items.find((row) => row.itemId === itemId) as MeterReadingLine;
    return {
      ...company,
      make,
      newAsset,
      partner,
      site,
      assets,
      contract,
      item1,
      item2,
      item3,
      move,
      save,
      list,
      ids,
      line,
    };
  }

  describe('조회', () => {
    it('검침하는 장비만 나오고, 아직 검침하지 않은 장비를 모아 볼 수 있다', async () => {
      const s = await setup();
      expect(await s.list('month=2026-09')).toMatchObject({ total: 0, targetCount: 0 });
      expect(s.ids(await s.list('month=2026-10&status=UNREAD'))).toEqual([s.item1.id, s.item2.id]);

      await s.save('2026-10', '2026-10-31', [{ itemId: s.item1.id, mono: 3600, color: 520 }]).expect(204);
      const unread = await s.list('month=2026-10&status=UNREAD');
      expect(s.ids(unread)).toEqual([s.item2.id]);
      expect(unread).toMatchObject({ total: 1, targetCount: 2, readCount: 1 });
      const read = await s.list('month=2026-10&status=READ');
      expect(read).toMatchObject({ total: 1, targetCount: 2, readCount: 1 });
      expect(read.items[0]).toMatchObject({
        itemId: s.item1.id,
        contract: { id: s.contract.id, contractNo: 'RC-000001' },
        partner: { id: s.partner.id, name: '서윤치과' },
        site: { name: '접수처' },
        asset: { serialNo: 'SN-1', product: { name: '컬러 복합기' } },
        hasMono: true,
        hasColor: true,
        previous: { readOn: '2026-10-05T00:00:00.000Z', mono: 100, color: 20 },
        reading: { readOn: '2026-10-31T00:00:00.000Z', mono: 3600, color: 520, source: 'MANUAL' },
      });
      // 다음 달에는 다시 검침할 장비가 되고, 앞 검침이 지난 카운터가 된다
      expect(s.ids(await s.list('month=2026-11&status=UNREAD'))).toEqual([s.item1.id, s.item2.id]);
      expect(await s.line('2026-11', s.item1.id)).toMatchObject({
        previous: { readOn: '2026-10-31T00:00:00.000Z', mono: 3600, color: 520 },
        reading: null,
      });
      expect(await s.line('2026-11', s.item2.id)).toMatchObject({
        hasColor: false,
        previous: { readOn: '2026-10-05T00:00:00.000Z', mono: 0, color: null },
      });
    });

    it('계약번호·거래처·장비로 찾고 거래처로 거르며 페이지를 나눈다', async () => {
      const s = await setup();
      for (const q of ['RC-000001', '서윤']) expect((await s.list(`month=2026-10&q=${encodeURI(q)}`)).total).toBe(2);
      expect(s.ids(await s.list('month=2026-10&q=sn-2'))).toEqual([s.item2.id]);
      expect((await s.list(`month=2026-10&partnerId=${s.partner.id}`)).total).toBe(2);
      expect((await s.list(`month=2026-10&partnerId=${s.contract.id}`)).total).toBe(0);
      const page = await s.list('month=2026-10&page=2&size=1');
      expect(s.ids(page)).toEqual([s.item2.id]);
      expect(page.total).toBe(2);
      await call('get', '/meter-readings?month=2026-13', s.token, s.companyId).expect(400);
      await call('get', '/meter-readings', s.token, s.companyId).expect(400);
    });

    it('달 중간에 반납한 장비는 검침 대상에서 빠지고, 교체로 나간 장비가 대상이 된다', async () => {
      const s = await setup();
      const spare = await s.newAsset('SN-4');
      const replaced = await s.move(`/items/${s.item1.id}/replace`, {
        date: '2026-11-15',
        assetId: spare.id,
        returned: { mono: 5000, color: 600 },
        dispatched: { mono: 7, color: 3 },
      });
      const next = (replaced.items as Created[]).find((item) => item.replacesId === s.item1.id)!;
      // 반납한 달(11월)부터 빠지고, 그 전 달(10월)에는 남는다
      expect(s.ids(await s.list('month=2026-10'))).toEqual([s.item1.id, s.item2.id]);
      expect(s.ids(await s.list('month=2026-11'))).toEqual([next.id, s.item2.id]);
      await s.save('2026-11', '2026-11-30', [{ itemId: s.item1.id, mono: 5000, color: 600 }]).expect(400);
      // 늦게라도 지난달 검침을 넣을 수 있고, 반납 카운터보다 클 수 없다
      expect((await s.line('2026-10', s.item1.id)).next).toEqual({
        readOn: '2026-11-15T00:00:00.000Z',
        mono: 5000,
        color: 600,
      });
      await s.save('2026-10', '2026-11-02', [{ itemId: s.item1.id, mono: 5001, color: 600 }]).expect(400);
      await s.save('2026-10', '2026-11-16', [{ itemId: s.item1.id, mono: 4000, color: 500 }]).expect(400);
      await s.save('2026-10', '2026-11-02', [{ itemId: s.item1.id, mono: 4000, color: 500 }]).expect(204);
    });
  });

  describe('입력', () => {
    it('직원도 여러 대를 한 번에 넣고, 같은 달에 다시 넣으면 고쳐진다', async () => {
      const s = await setup();
      const staff = await t.newMember(s.companyId, 'STAFF');
      const items = [
        { itemId: s.item1.id, mono: 3600, color: 520 },
        { itemId: s.item2.id, mono: 900 },
      ];
      await s.save('2026-10', '2026-10-31', items, staff).expect(204);
      await s.save('2026-10', '2026-10-30', [{ itemId: s.item2.id, mono: 950 }]).expect(204);
      expect(await s.list('month=2026-10')).toMatchObject({ total: 2, readCount: 2 });
      expect((await s.line('2026-10', s.item2.id)).reading).toMatchObject({
        readOn: '2026-10-30T00:00:00.000Z',
        mono: 950,
      });
    });

    it('카운터와 검침일은 앞뒤 검침 사이여야 하고, 한 대라도 틀리면 모두 저장하지 않는다', async () => {
      const s = await setup();
      const good = { itemId: s.item2.id, mono: 900 };
      const bad: [string, string, Body][] = [
        ['2026-10', '2026-10-31', { itemId: s.item1.id, mono: 99, color: 20 }], // 출고 카운터보다 작음
        ['2026-10', '2026-10-31', { itemId: s.item1.id, mono: 200, color: 19 }],
        ['2026-10', '2026-10-04', { itemId: s.item1.id, mono: 200, color: 30 }], // 출고 전
        ['2026-10', '2026-10-31', { itemId: s.item1.id, mono: 200 }], // 컬러 빠짐
        ['2026-10', '2026-10-31', { itemId: s.item3.id, mono: 200 }], // 검침하지 않는 장비
        ['2026-09', '2026-10-31', { itemId: s.item1.id, mono: 200, color: 30 }], // 출고 전 달
        ['2026-11', '2026-10-31', { itemId: s.item1.id, mono: 200, color: 30 }], // 그 달 1일 전
        ['2099-01', '2099-01-01', { itemId: s.item1.id, mono: 200, color: 30 }], // 앞으로의 달
        ['2026-10', '2099-01-01', { itemId: s.item1.id, mono: 200, color: 30 }],
        ['2026-10', '2026-10-31', good], // 같은 장비 두 번
      ];
      for (const [month, readOn, item] of bad) await s.save(month, readOn, [good, item]).expect(400);
      expect((await s.list('month=2026-10')).readCount).toBe(0);

      // 11월을 먼저 넣으면 10월은 11월 값을 넘을 수 없다
      await s.save('2026-11', '2026-11-30', [good]).expect(204);
      expect((await s.line('2026-10', s.item2.id)).next).toMatchObject({ mono: 900 });
      expect((await s.line('2026-11', s.item2.id)).next).toEqual({ readOn: null, mono: null, color: null });
      await s.save('2026-10', '2026-10-31', [{ ...good, mono: 901 }]).expect(400);
      await s.save('2026-10', '2026-12-01', [{ ...good, mono: 500 }]).expect(400);
      await s.save('2026-10', '2026-10-31', [{ ...good, mono: 500 }]).expect(204);
      await s.save('2026-11', '2026-11-30', [{ ...good, mono: 499 }]).expect(400);
    });

    it('검침을 지우면 다시 검침할 장비가 된다', async () => {
      const s = await setup();
      await s.save('2026-10', '2026-10-31', [{ itemId: s.item2.id, mono: 900 }]).expect(204);
      const { reading } = await s.line('2026-10', s.item2.id);
      await call('delete', `/meter-readings/${reading!.id}`, s.token, s.companyId).expect(204);
      await call('delete', `/meter-readings/${reading!.id}`, s.token, s.companyId).expect(404);
      expect((await s.line('2026-10', s.item2.id)).reading).toBeNull();
    });
  });

  it('마지막 검침보다 작은 카운터나 앞선 날짜로 반납할 수 없고, 검침한 장비는 출고를 취소할 수 없다', async () => {
    const s = await setup();
    await s.save('2026-11', '2026-11-20', [{ itemId: s.item2.id, mono: 900 }]).expect(204);
    await s.move('/return', { date: '2026-11-25', items: [{ itemId: s.item2.id, mono: 899 }] }, 400);
    await s.move('/return', { date: '2026-11-19', items: [{ itemId: s.item2.id, mono: 900 }] }, 400);
    await s.move(`/items/${s.item2.id}/cancel-dispatch`, {}, 400);
    await s.move('/return', { date: '2026-11-25', items: [{ itemId: s.item2.id, mono: 950 }] });
    // 반납 전에 검침한 달은 그대로 보이고 고칠 수 있지만, 반납 카운터를 넘을 수 없다
    expect(s.ids(await s.list('month=2026-11&status=READ'))).toEqual([s.item2.id]);
    await s.save('2026-11', '2026-11-20', [{ itemId: s.item2.id, mono: 951 }]).expect(400);
    await s.save('2026-11', '2026-11-20', [{ itemId: s.item2.id, mono: 940 }]).expect(204);
    expect(s.ids(await s.list('month=2026-12'))).toEqual([s.item1.id]);
  });

  it('재계약으로 넘어온 장비는 새 계약에서 이어서 검침한다', async () => {
    const s = await setup();
    await s.save('2026-10', '2026-10-31', [{ itemId: s.item2.id, mono: 900 }]).expect(204);
    const renewal = await s.make('/rental-contracts', {
      partnerId: s.partner.id,
      startDate: '2026-11-10',
      endDate: '2029-11-09',
      renewedFromId: s.contract.id,
      items: [{ assetId: s.assets[1].id, monthlyFee: 40000, monoIncluded: 3000, monoUnitFee: 10 }],
    });
    const item = (renewal.items as Created[])[0];
    const dispatch = (mono: number, status: number) =>
      s.make(
        `/rental-contracts/${renewal.id}/dispatch`,
        { date: '2026-11-10', items: [{ itemId: item.id, mono }] },
        status,
      );
    await dispatch(899, 400);
    await dispatch(1200, 201);
    expect(s.ids(await s.list('month=2026-11'))).toEqual([s.item1.id, item.id]);
    expect((await s.line('2026-11', item.id)).previous).toMatchObject({ mono: 1200 });
    // 두 계약의 장비를 한 번에 넣어도 된다
    const items = [
      { itemId: item.id, mono: 2000 },
      { itemId: s.item1.id, mono: 4000, color: 700 },
    ];
    await s.save('2026-11', '2026-11-30', items).expect(204);
  });

  it('검침과 반납이 겹쳐도 카운터 순서가 어긋나지 않는다', async () => {
    const s = await setup();
    const [saved, returned] = await Promise.all([
      s.save('2026-11', '2026-11-20', [{ itemId: s.item2.id, mono: 900 }]),
      call('post', `/rental-contracts/${s.contract.id}/return`, s.token, s.companyId).send({
        date: '2026-11-25',
        items: [{ itemId: s.item2.id, mono: 500 }],
      }),
    ]);
    expect([saved.status, returned.status].filter((status) => status === 400)).toHaveLength(1);
  });

  it('다른 회사의 장비는 보이지 않고, 검침하거나 지우면 404', async () => {
    const s = await setup();
    await s.save('2026-10', '2026-10-31', [{ itemId: s.item2.id, mono: 900 }]).expect(204);
    const { reading } = await s.line('2026-10', s.item2.id);
    const other = await t.newCompany();
    const res = await call('get', '/meter-readings?month=2026-10', other.token, other.companyId).expect(200);
    expect(res.body).toMatchObject({ total: 0, targetCount: 0, readCount: 0 });
    await call('post', '/meter-readings', other.token, other.companyId)
      .send({ month: '2026-10', readOn: '2026-10-31', items: [{ itemId: s.item2.id, mono: 950 }] })
      .expect(404);
    await call('delete', `/meter-readings/${reading!.id}`, other.token, other.companyId).expect(404);
    expect((await s.line('2026-10', s.item2.id)).reading).toMatchObject({ mono: 900 });
  });
});
