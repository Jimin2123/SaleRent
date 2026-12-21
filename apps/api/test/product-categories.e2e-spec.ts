import { createCompanyApp, type CompanyApp } from './helpers/company-app.js';

describe('품목 분류 (e2e)', () => {
  let t: CompanyApp;
  let call: CompanyApp['call'];
  let newCompany: CompanyApp['newCompany'];
  let newMember: CompanyApp['newMember'];

  async function createCategory(token: string, companyId: string, body: Record<string, unknown>) {
    const res = await call('post', '/product-categories', token, companyId).send(body).expect(201);
    return res.body as { id: string } & Record<string, unknown>;
  }

  beforeAll(async () => {
    t = await createCompanyApp();
    ({ call, newCompany, newMember } = t);
  });

  afterAll(async () => {
    await t.close();
  });

  it('대분류 밑에 중분류를 만들고, 목록은 정렬 순서대로 묶어서 준다', async () => {
    const { token, companyId } = await newCompany();
    const supplies = await createCategory(token, companyId, { name: '소모품', sortOrder: 2 });
    const machines = await createCategory(token, companyId, { name: ' 복합기 ', sortOrder: 1 });
    await createCategory(token, companyId, { name: '컬러', parentId: machines.id, sortOrder: 2 });
    await createCategory(token, companyId, { name: '흑백', parentId: machines.id, sortOrder: 1 });

    const res = await call('get', '/product-categories', token, companyId).expect(200);
    const tree = res.body as { id: string; name: string; children: { name: string }[] }[];
    expect(tree.map((c) => c.name)).toEqual(['복합기', '소모품']);
    expect(tree[0].children.map((c) => c.name)).toEqual(['흑백', '컬러']);
    expect(tree[1]).toMatchObject({ id: supplies.id, children: [] });
  });

  it('중분류 밑에는 만들 수 없다 (400)', async () => {
    const { token, companyId } = await newCompany();
    const top = await createCategory(token, companyId, { name: '복합기' });
    const mid = await createCategory(token, companyId, { name: '컬러', parentId: top.id });
    await call('post', '/product-categories', token, companyId).send({ name: 'A3', parentId: mid.id }).expect(400);
  });

  it('이름·순서를 고치고 사용 중지할 수 있다', async () => {
    const { token, companyId } = await newCompany();
    const top = await createCategory(token, companyId, { name: '프린터' });
    const res = await call('patch', `/product-categories/${top.id}`, token, companyId)
      .send({ name: '레이저 프린터', sortOrder: 3, isActive: false })
      .expect(200);
    expect(res.body).toMatchObject({ name: '레이저 프린터', sortOrder: 3, isActive: false });
  });

  it('같은 상위 분류 안에서 이름이 겹치면 409, 다른 상위 분류면 괜찮다', async () => {
    const { token, companyId } = await newCompany();
    const machines = await createCategory(token, companyId, { name: '복합기' });
    const printers = await createCategory(token, companyId, { name: '프린터' });
    await call('post', '/product-categories', token, companyId).send({ name: '복합기' }).expect(409);
    await createCategory(token, companyId, { name: '컬러', parentId: machines.id });
    await createCategory(token, companyId, { name: '컬러', parentId: printers.id });
    await call('post', '/product-categories', token, companyId)
      .send({ name: '컬러', parentId: machines.id })
      .expect(409);
    await call('patch', `/product-categories/${printers.id}`, token, companyId).send({ name: '복합기' }).expect(409);
  });

  it('빈 이름은 400', async () => {
    const { token, companyId } = await newCompany();
    await call('post', '/product-categories', token, companyId).send({ name: '  ' }).expect(400);
  });

  it('직원도 분류를 만들 수 있지만 고치면 403', async () => {
    const { token, companyId } = await newCompany();
    const top = await createCategory(token, companyId, { name: '복합기' });
    const staff = await newMember(companyId, 'STAFF');
    await call('get', '/product-categories', staff, companyId).expect(200);
    await createCategory(staff, companyId, { name: '프린터' });
    await call('patch', `/product-categories/${top.id}`, staff, companyId).send({ name: '스캐너' }).expect(403);
  });

  describe('키워드 검색', () => {
    it('이름이나 대분류 이름에 키워드가 든 사용 중인 분류를 이름순으로 찾는다', async () => {
      const { token, companyId } = await newCompany();
      const printer = await createCategory(token, companyId, { name: '프린터' });
      const laser = await createCategory(token, companyId, { name: '레이저', parentId: printer.id });
      const label = await createCategory(token, companyId, { name: '라벨 프린터' });
      await createCategory(token, companyId, { name: '복합기' });
      const old = await createCategory(token, companyId, { name: '잉크 프린터' });
      await call('patch', `/product-categories/${old.id}`, token, companyId).send({ isActive: false }).expect(200);

      const staff = await newMember(companyId, 'STAFF');
      const res = await call('get', '/product-categories/search?q=프린터', staff, companyId).expect(200);
      expect(res.body).toEqual([
        { id: label.id, name: '라벨 프린터', parent: null },
        { id: laser.id, name: '레이저', parent: { id: printer.id, name: '프린터' } },
        { id: printer.id, name: '프린터', parent: null },
      ]);
    });

    it('사용 중지한 대분류 밑 중분류는 빠진다', async () => {
      const { token, companyId } = await newCompany();
      const top = await createCategory(token, companyId, { name: '복합기' });
      await createCategory(token, companyId, { name: '컬러', parentId: top.id });
      await call('patch', `/product-categories/${top.id}`, token, companyId).send({ isActive: false }).expect(200);
      const res = await call('get', '/product-categories/search?q=컬러', token, companyId).expect(200);
      expect(res.body).toEqual([]);
    });

    it('키워드가 없거나 비면 사용 중인 분류 전체를 이름순으로', async () => {
      const { token, companyId } = await newCompany();
      const printer = await createCategory(token, companyId, { name: '프린터' });
      const mfp = await createCategory(token, companyId, { name: '복합기' });
      const old = await createCategory(token, companyId, { name: '팩스' });
      await call('patch', `/product-categories/${old.id}`, token, companyId).send({ isActive: false }).expect(200);
      const names = [
        { id: mfp.id, name: '복합기', parent: null },
        { id: printer.id, name: '프린터', parent: null },
      ];
      const none = await call('get', '/product-categories/search', token, companyId).expect(200);
      expect(none.body).toEqual(names);
      const blank = await call('get', '/product-categories/search?q=%20', token, companyId).expect(200);
      expect(blank.body).toEqual(names);
    });

    it('다른 회사 분류는 안 나온다', async () => {
      const a = await newCompany();
      const b = await newCompany();
      await createCategory(b.token, b.companyId, { name: '프린터' });
      const res = await call('get', '/product-categories/search?q=프린터', a.token, a.companyId).expect(200);
      expect(res.body).toEqual([]);
      const all = await call('get', '/product-categories/search', a.token, a.companyId).expect(200);
      expect(all.body).toEqual([]);
    });
  });

  it('다른 회사 분류는 안 보이고, 고치거나 부모로 지정하면 404', async () => {
    const a = await newCompany();
    const b = await newCompany();
    const other = await createCategory(b.token, b.companyId, { name: '남의 분류' });

    const res = await call('get', '/product-categories', a.token, a.companyId).expect(200);
    expect(res.body).toEqual([]);
    await call('patch', `/product-categories/${other.id}`, a.token, a.companyId).send({ name: 'x' }).expect(404);
    await call('post', '/product-categories', a.token, a.companyId)
      .send({ name: '중분류', parentId: other.id })
      .expect(404);
  });
});
