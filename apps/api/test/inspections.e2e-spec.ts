import type { DueInspectionList, InspectionItem, InspectionList } from './../src/interfaces/inspection.interface.js';
import { createCompanyApp, type CompanyApp } from './helpers/company-app.js';

describe('정기점검 (e2e)', () => {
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
    const send = (method: 'post' | 'patch' | 'delete', path: string, body: Body = {}, as = token) =>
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
    const newPartner = (name: string, body: Body = {}) => make('/partners', { partyType: 'BUSINESS', name, ...body });
    // 장비 한 대짜리 계약. dispatchedOn이 있으면 그날 출고한다
    const newContract = async (partnerId: string, dispatchedOn: string | null, body: Body = {}) => {
      const asset = await make('/assets', { productId: product.id });
      const contract = await make('/rental-contracts', {
        partnerId,
        startDate: '2026-01-01',
        endDate: '2029-12-31',
        inspectionMonths: 3,
        items: [{ assetId: asset.id, monthlyFee: 80000 }],
        ...body,
      });
      const [item] = contract.items as Created[];
      if (dispatchedOn) await move(contract.id, 'dispatch', dispatchedOn, item.id);
      return { ...contract, itemId: item.id, assetId: asset.id };
    };
    const move = (id: string, path: string, date: string, itemId: string) =>
      send('post', `/rental-contracts/${id}/${path}`, { date, items: [{ itemId }] }).expect(201);
    const record = (contractId: string, inspectedOn: string, as = token) =>
      send('post', '/inspections', { contractId, inspectedOn, work: '롤러 청소' }, as);
    const due = async (query = '') =>
      (await call('get', `/inspections/due?${query}`, token, companyId).expect(200)).body as DueInspectionList;
    const next = async (query = '') =>
      (await due(query)).items.map((item) => [item.contractNo, String(item.nextInspectionOn).slice(0, 10)]);
    const list = async (query = '') =>
      (await call('get', `/inspections?${query}`, token, companyId).expect(200)).body as InspectionList;
    return { ...company, send, make, newPartner, newContract, move, record, due, next, list };
  }

  it('다음 점검일이 빠른 순으로 보이고, 점검을 기록하면 넘어가고 지우면 돌아온다', async () => {
    const s = await setup();
    const partner = await s.newPartner('서윤치과', { managerMemberId: s.memberId });
    const first = await s.newContract(partner.id, '2026-10-05');
    await s.newContract(partner.id, '2026-08-31', { inspectionMonths: 6 });
    expect((await s.due()).items[0]).toEqual({
      id: first.id,
      contractNo: 'RC-000001',
      inspectionMonths: 3,
      inspectionDay: null,
      partner: { id: partner.id, name: '서윤치과', managerMember: { id: s.memberId, user: { name: '김대표' } } },
      itemCount: 1,
      lastInspectedOn: null,
      nextInspectionOn: '2027-01-05T00:00:00.000Z',
    });
    // 2월에는 31일이 없어 말일이 된다
    expect(await s.next()).toEqual([
      ['RC-000001', '2027-01-05'],
      ['RC-000002', '2027-02-28'],
    ]);

    const recorded = (await s.record(first.id, '2026-12-10').expect(201)).body as InspectionItem;
    expect(recorded).toMatchObject({
      inspectedOn: '2026-12-10T00:00:00.000Z',
      work: '롤러 청소',
      contract: { id: first.id, contractNo: 'RC-000001', partner: { name: '서윤치과' } },
      actorMember: { id: s.memberId, user: { name: '김대표' } },
    });
    // 나중에 적은 앞선 점검은 다음 점검일을 당기지 않는다
    await s.record(first.id, '2026-11-01').expect(201);
    expect(await s.next()).toEqual([
      ['RC-000002', '2027-02-28'],
      ['RC-000001', '2027-03-10'],
    ]);
    const records = await s.list(`contractId=${first.id}`);
    expect(records.items.map((item) => String(item.inspectedOn).slice(0, 10))).toEqual(['2026-12-10', '2026-11-01']);

    await s.send('delete', `/inspections/${recorded.id}`).expect(204);
    await s.send('delete', `/inspections/${recorded.id}`).expect(404);
    expect(await s.next(`contractId=${first.id}`)).toEqual([['RC-000001', '2027-02-01']]);
  });

  it('점검할 날을 정하면 주기만큼 지난 때와 가장 가까운 그날이 다음 점검일이다', async () => {
    const s = await setup();
    const partner = await s.newPartner('서윤치과');
    const cases: [months: number, day: number, inspectedOn: string, next: string][] = [
      [3, 15, '2026-11-15', '2027-02-15'],
      // 늦게 가거나 일찍 가도 원래 날짜로 돌아온다
      [3, 15, '2026-11-20', '2027-02-15'],
      [1, 28, '2026-12-02', '2026-12-28'],
      [1, 5, '2026-11-28', '2027-01-05'],
      // 그 달에 없는 날이면 말일
      [2, 31, '2026-12-21', '2027-02-28'],
      [12, 1, '2026-12-01', '2027-12-01'],
    ];
    for (const [inspectionMonths, inspectionDay, inspectedOn, next] of cases) {
      const contract = await s.newContract(partner.id, '2026-10-05', { inspectionMonths, inspectionDay });
      await s.record(contract.id, inspectedOn).expect(201);
      expect((await s.next(`contractId=${contract.id}`))[0][1]).toBe(next);
    }
    // 점검한 적이 없으면 처음 출고한 날부터 센다
    const fresh = await s.newContract(partner.id, '2026-12-10', { inspectionMonths: 1, inspectionDay: 15 });
    expect((await s.next(`contractId=${fresh.id}`))[0][1]).toBe('2027-01-15');
  });

  it('장비가 나가 있고 점검 주기가 있는 계약만 보인다', async () => {
    const s = await setup();
    const partner = await s.newPartner('서윤치과');
    await s.newContract(partner.id, null);
    await s.newContract(partner.id, '2026-10-05', { inspectionMonths: null });
    const returned = await s.newContract(partner.id, '2026-10-05');
    const ended = await s.newContract(partner.id, '2026-10-05');
    const active = await s.newContract(partner.id, '2026-10-05');
    await s.move(returned.id, 'return', '2026-11-01', returned.itemId);
    await s.move(ended.id, 'terminate', '2026-11-01', ended.itemId);
    expect((await s.due()).items.map((item) => item.id)).toEqual([active.id]);
  });

  it('거래처, 담당 직원, 거래처명과 계약번호로 찾고 나눠서 본다', async () => {
    const s = await setup();
    const mine = await s.newPartner('서윤치과', { managerMemberId: s.memberId });
    const other = await s.newPartner('가나상사');
    const a = await s.newContract(mine.id, '2026-10-05');
    const b = await s.newContract(other.id, '2026-10-06');
    const ids = async (query: string) => (await s.due(query)).items.map((item) => item.id);
    expect(await ids(`managerMemberId=${s.memberId}`)).toEqual([a.id]);
    expect(await ids(`partnerId=${other.id}`)).toEqual([b.id]);
    expect(await ids(`q=${encodeURIComponent('가나')}`)).toEqual([b.id]);
    expect(await ids('q=rc-000001')).toEqual([a.id]);
    expect(await s.due('page=2&size=1')).toMatchObject({ items: [{ id: b.id }], total: 2, page: 2, size: 1 });

    await s.record(a.id, '2026-12-01').expect(201);
    await s.record(b.id, '2026-12-02').expect(201);
    expect((await s.list(`partnerId=${mine.id}`)).items.map((item) => item.contract.id)).toEqual([a.id]);
    expect(await s.list('page=2&size=1')).toMatchObject({ items: [{ contract: { id: a.id } }], total: 2 });
  });

  it('재계약하면 이전 계약의 점검과 출고에서 이어진다', async () => {
    const s = await setup();
    const partner = await s.newPartner('서윤치과');
    const renew = async (dispatchedOn: string) => {
      const old = await s.newContract(partner.id, dispatchedOn);
      const renewal = await s.make('/rental-contracts', {
        partnerId: partner.id,
        renewedFromId: old.id,
        startDate: '2026-12-01',
        endDate: '2029-11-30',
        inspectionMonths: 6,
        items: [{ assetId: old.assetId, monthlyFee: 70000 }],
      });
      await s.move(renewal.id, 'dispatch', '2026-12-01', (renewal.items as Created[])[0].id);
      return { old, renewal };
    };
    const { old, renewal } = await renew('2026-10-05');
    // 점검한 적이 없으면 맨 처음 출고한 날부터 센다
    expect(await s.next(`contractId=${renewal.id}`)).toEqual([['RC-000002', '2027-04-05']]);
    // 재계약 전에 점검한 것은 끝난 이전 계약에 남길 수 있다
    await s.record(renewal.id, '2026-11-20').expect(400);
    await s.record(old.id, '2026-11-20').expect(201);
    expect((await s.due()).items).toMatchObject([
      {
        id: renewal.id,
        lastInspectedOn: '2026-11-20T00:00:00.000Z',
        nextInspectionOn: '2027-05-20T00:00:00.000Z',
      },
    ]);
  });

  it('앞으로의 날짜나 장비가 나가 있지 않던 날로는 기록할 수 없다', async () => {
    const s = await setup();
    const partner = await s.newPartner('서윤치과');
    const contract = await s.newContract(partner.id, '2026-10-05', { inspectionMonths: null });
    const draft = await s.newContract(partner.id, null);
    await s.record(contract.id, '2999-01-01').expect(400);
    await s.record(contract.id, '2026-10-04').expect(400);
    await s.record(draft.id, '2026-12-01').expect(400);
    await s.record(contract.id, '2026-13-01').expect(400);
    await s.send('post', '/inspections', { contractId: contract.id, inspectedOn: '2026-12-01', work: ' ' }).expect(400);
    // 점검 주기가 없어도 나가 있던 날이면 기록할 수 있다
    await s.record(contract.id, '2026-10-05').expect(201);
    await s.move(contract.id, 'return', '2026-11-01', contract.itemId);
    await s.record(contract.id, '2026-11-01').expect(201);
    await s.record(contract.id, '2026-11-02').expect(400);
  });

  it('직원도 기록하고 지울 수 있지만, 다른 회사의 점검은 보거나 바꿀 수 없다', async () => {
    const s = await setup();
    const partner = await s.newPartner('서윤치과');
    const contract = await s.newContract(partner.id, '2026-10-05');
    const staff = await t.newMember(s.companyId, 'STAFF');
    const mine = (await s.record(contract.id, '2026-12-01', staff).expect(201)).body as InspectionItem;
    const kept = (await s.record(contract.id, '2026-12-02', staff).expect(201)).body as InspectionItem;
    await s.send('delete', `/inspections/${mine.id}`, {}, staff).expect(204);

    const other = await setup();
    await other.record(contract.id, '2026-12-01').expect(404);
    await other.send('delete', `/inspections/${kept.id}`).expect(404);
    expect(await other.list(`contractId=${contract.id}`)).toMatchObject({ items: [], total: 0 });
    expect(await other.due(`contractId=${contract.id}`)).toMatchObject({ items: [], total: 0 });
    expect((await s.list()).items.map((item) => item.id)).toEqual([kept.id]);
  });
});
