import type { InspectionItem, InspectionList } from './../src/interfaces/inspection.interface.js';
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
    const list = async (query = '') =>
      (await call('get', `/inspections?${query}`, token, companyId).expect(200)).body as InspectionList;
    return { ...company, send, make, newPartner, newContract, move, record, list };
  }

  it('점검한 날과 한 일을 기록하고, 최근 순으로 보고, 지운다', async () => {
    const s = await setup();
    const partner = await s.newPartner('서윤치과');
    const first = await s.newContract(partner.id, '2026-10-05');
    const recorded = (await s.record(first.id, '2026-12-10').expect(201)).body as InspectionItem;
    expect(recorded).toMatchObject({
      inspectedOn: '2026-12-10T00:00:00.000Z',
      work: '롤러 청소',
      contract: { id: first.id, contractNo: 'RC-000001', partner: { name: '서윤치과' } },
      actorMember: { id: s.memberId, user: { name: '김대표' } },
    });
    await s.record(first.id, '2026-11-01').expect(201);
    const records = await s.list(`contractId=${first.id}`);
    expect(records.items.map((item) => String(item.inspectedOn).slice(0, 10))).toEqual(['2026-12-10', '2026-11-01']);

    await s.send('delete', `/inspections/${recorded.id}`).expect(204);
    await s.send('delete', `/inspections/${recorded.id}`).expect(404);
    expect((await s.list()).items).toHaveLength(1);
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
    expect((await s.list()).items.map((item) => item.id)).toEqual([kept.id]);
  });
});
