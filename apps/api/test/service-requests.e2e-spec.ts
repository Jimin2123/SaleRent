import type { ServiceRequestDetail, ServiceRequestList } from './../src/interfaces/service-request.interface.js';
import { todayInKorea } from './../src/utils/date.util.js';
import { createCompanyApp, type CompanyApp } from './helpers/company-app.js';

describe('AS 접수 (e2e)', () => {
  let t: CompanyApp;
  let call: CompanyApp['call'];

  type Body = Record<string, unknown>;
  type Created = { id: string } & Body;

  beforeAll(async () => {
    t = await createCompanyApp();
    ({ call } = t);
  });

  afterAll(() => t.close());

  // 서윤치과에 한 대(item1)가 나가 있고, 한 대(item2)는 아직 출고 전이다
  async function setup() {
    const company = await t.newCompany();
    const { token, companyId } = company;
    const send = (method: 'post' | 'put' | 'patch' | 'delete', path: string, body: Body = {}, as = token) =>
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
    const site = await make(`/partners/${partner.id}/sites`, { name: '접수처' });
    const asset1 = await make('/assets', { productId: product.id, serialNo: 'SN-1' });
    const asset2 = await make('/assets', { productId: product.id, serialNo: 'SN-2' });
    const contract = await make('/rental-contracts', {
      partnerId: partner.id,
      startDate: '2026-10-01',
      endDate: '2029-09-30',
      items: [
        { assetId: asset1.id, siteId: site.id, monthlyFee: 80000 },
        { assetId: asset2.id, monthlyFee: 50000 },
      ],
    });
    const [item1, item2] = contract.items as Created[];
    const move = (path: string, body: Body) => send('post', `/rental-contracts/${contract.id}${path}`, body);
    await move('/dispatch', { date: '2026-10-05', items: [{ itemId: item1.id }] }).expect(201);

    const receive = (body: Body = {}, as = token) =>
      send('post', '/service-requests', { partnerId: partner.id, symptom: '종이 걸림', ...body }, as);
    const received = async (body: Body = {}, as = token) =>
      (await receive(body, as).expect(201)).body as ServiceRequestDetail;
    const get = async (id: string) =>
      (await call('get', `/service-requests/${id}`, token, companyId).expect(200)).body as ServiceRequestDetail;
    const ids = async (query = '') =>
      (
        (await call('get', `/service-requests?${query}`, token, companyId).expect(200)).body as ServiceRequestList
      ).items.map((item) => item.id);
    return { ...company, send, make, product, partner, asset1, item1, item2, move, receive, received, get, ids };
  }

  describe('접수', () => {
    it('나가 있는 장비를 골라 담당과 방문 예정일을 정해 접수한다', async () => {
      const s = await setup();
      const request = await s.received({
        rentalItemId: s.item1.id,
        symptom: '  종이 걸림  ',
        contactName: '김실장',
        contactPhone: '010-1234-5678',
        assigneeMemberId: s.memberId,
        visitDueOn: '2026-12-24',
      });
      expect(request).toMatchObject({
        status: 'OPEN',
        symptom: '종이 걸림',
        contactName: '김실장',
        contactPhone: '010-1234-5678',
        visitDueOn: '2026-12-24T00:00:00.000Z',
        partner: { id: s.partner.id, name: '서윤치과' },
        assigneeMember: { id: s.memberId, user: { name: '김대표' } },
        actorMember: { id: s.memberId },
        rentalItem: { id: s.item1.id, asset: { id: s.asset1.id }, site: { name: '접수처' } },
        closedAt: null,
        closedByMember: null,
        visits: [],
      });
    });

    it('임대 장비가 아니어도 직원이 접수할 수 있다', async () => {
      const s = await setup();
      const staff = await t.newMember(s.companyId, 'STAFF');
      expect(await s.received({ symptom: '판매한 프린터 연결 안 됨' }, staff)).toMatchObject({
        rentalItem: null,
        assigneeMember: null,
        visitDueOn: null,
        actorMember: { user: { name: '이직원' } },
      });
    });

    it('증상이 비었거나, 나가 있지 않은 장비나 다른 거래처의 장비면 400', async () => {
      const s = await setup();
      await s.receive({ symptom: ' ' }).expect(400);
      await s.receive({ visitDueOn: '2026-13-01' }).expect(400);
      await s.receive({ rentalItemId: s.item2.id }).expect(400);
      const other = await s.make('/partners', { partyType: 'BUSINESS', name: '한빛상사' });
      await s.receive({ partnerId: other.id, rentalItemId: s.item1.id }).expect(400);
    });

    it('퇴사한 직원은 담당으로 정할 수 없다', async () => {
      const s = await setup();
      await t.newMember(s.companyId, 'STAFF');
      const staff = await t.prisma.companyMember.findFirstOrThrow({ where: { companyId: s.companyId, role: 'STAFF' } });
      const request = await s.received({ assigneeMemberId: staff.id });
      await t.prisma.companyMember.update({ where: { id: staff.id }, data: { status: 'LEFT', leftAt: new Date() } });
      await s.receive({ assigneeMemberId: staff.id }).expect(400);
      // 이미 정해 둔 담당은 다른 항목을 고칠 때 그대로 둘 수 있다
      await s
        .send('patch', `/service-requests/${request.id}`, { assigneeMemberId: staff.id, symptom: '줄 생김' })
        .expect(200);
    });

    it('AS를 접수한 장비는 출고를 취소할 수 없다', async () => {
      const s = await setup();
      await s.received({ rentalItemId: s.item1.id });
      await s.move(`/items/${s.item1.id}/cancel-dispatch`, {}).expect(400);
    });
  });

  describe('처리', () => {
    it('보낸 항목만 바꾸고 null로 비운다', async () => {
      const s = await setup();
      const { id } = await s.received({
        assigneeMemberId: s.memberId,
        visitDueOn: '2026-12-24',
        contactName: '김실장',
      });
      const res = await s
        .send('patch', `/service-requests/${id}`, {
          rentalItemId: s.item1.id,
          visitDueOn: '2026-12-26',
          contactName: null,
        })
        .expect(200);
      expect(res.body).toMatchObject({
        symptom: '종이 걸림',
        contactName: null,
        visitDueOn: '2026-12-26T00:00:00.000Z',
        assigneeMember: { id: s.memberId },
        rentalItem: { id: s.item1.id },
      });
      await s.send('patch', `/service-requests/${id}`, { symptom: null }).expect(400);
      await s.send('patch', `/service-requests/${id}`, { rentalItemId: s.item2.id }).expect(400);
    });

    it('방문할 때마다 기록을 남기고, 잘못 적은 기록은 지운다', async () => {
      const s = await setup();
      const { id } = await s.received();
      const visit = (body: Body) => s.send('post', `/service-requests/${id}/visits`, body);
      await visit({ visitedOn: '2026-12-05', work: '정착기 교환' }).expect(201);
      await visit({ visitedOn: '2026-12-03', work: '부품 주문' }).expect(201);
      await visit({ visitedOn: '2999-01-01', work: '정착기 교환' }).expect(400);
      await visit({ visitedOn: '2026-12-05', work: ' ' }).expect(400);
      const { visits } = await s.get(id);
      expect(visits).toMatchObject([
        { visitedOn: '2026-12-03T00:00:00.000Z', work: '부품 주문', actorMember: { user: { name: '김대표' } } },
        { visitedOn: '2026-12-05T00:00:00.000Z', work: '정착기 교환' },
      ]);

      // 다른 접수의 방문 기록은 지워지지 않는다
      const other = await s.received();
      await s.send('delete', `/service-requests/${other.id}/visits/${visits[0].id}`).expect(404);
      await s.send('delete', `/service-requests/${id}/visits/${visits[0].id}`).expect(200);
      expect((await s.get(id)).visits.map((row) => row.work)).toEqual(['정착기 교환']);
    });

    it.each([
      ['complete', 'DONE'],
      ['cancel', 'CANCELED'],
    ])('%s하면 고칠 수 없고, 다시 열면 고칠 수 있다', async (action, status) => {
      const s = await setup();
      const { id } = await s.received();
      const path = `/service-requests/${id}`;
      await s.send('post', `${path}/visits`, { visitedOn: '2026-12-05', work: '점검' }).expect(201);
      const { visits } = await s.get(id);
      await s.send('post', `${path}/reopen`).expect(409);

      const closed = (await s.send('post', `${path}/${action}`).expect(200)).body as ServiceRequestDetail;
      expect(closed).toMatchObject({ status, closedByMember: { id: s.memberId } });
      expect(closed.closedAt).not.toBeNull();
      await s.send('post', `${path}/complete`).expect(409);
      await s.send('post', `${path}/cancel`).expect(409);
      await s.send('patch', path, { symptom: '줄 생김' }).expect(409);
      await s.send('post', `${path}/visits`, { visitedOn: '2026-12-05', work: '점검' }).expect(409);
      await s.send('delete', `${path}/visits/${visits[0].id}`).expect(409);

      const opened = await s.send('post', `${path}/reopen`).expect(200);
      expect(opened.body).toMatchObject({ status: 'IN_PROGRESS', closedAt: null, closedByMember: null });
      await s.send('patch', path, { symptom: '줄 생김' }).expect(200);
    });
  });

  describe('진행 중', () => {
    it('접수로 시작하고, 직접 시작하거나 첫 방문을 기록하면 진행 중이 된다', async () => {
      const s = await setup();
      const first = await s.received();
      expect(first).toMatchObject({ status: 'OPEN', startedAt: null });
      const started = await s.send('post', `/service-requests/${first.id}/start`).expect(200);
      expect(started.body).toMatchObject({ status: 'IN_PROGRESS' });
      const { startedAt } = started.body as ServiceRequestDetail;
      expect(startedAt).not.toBeNull();
      await s.send('post', `/service-requests/${first.id}/start`).expect(409);

      // 방문을 기록해도 시작한 때는 그대로고, 기록을 지워도 접수로 돌아가지 않는다
      const path = `/service-requests/${first.id}/visits`;
      const visited = await s.send('post', path, { visitedOn: '2026-12-05', work: '점검' }).expect(201);
      expect(visited.body).toMatchObject({ status: 'IN_PROGRESS', startedAt });
      const { visits } = visited.body as ServiceRequestDetail;
      const removed = await s.send('delete', `${path}/${visits[0].id}`).expect(200);
      expect(removed.body).toMatchObject({ status: 'IN_PROGRESS' });

      const second = await s.received();
      const res = await s
        .send('post', `/service-requests/${second.id}/visits`, { visitedOn: '2026-12-05', work: '점검' })
        .expect(201);
      expect(res.body).toMatchObject({ status: 'IN_PROGRESS' });
    });

    it('장비를 회수하면 진행 중이 되고, 회수하지 못하면 접수로 남는다', async () => {
      const s = await setup();
      const { id } = await s.received({ rentalItemId: s.item1.id });
      await s.send('post', `/service-requests/${id}/return`, { date: '2026-10-01' }).expect(400);
      expect(await s.get(id)).toMatchObject({ status: 'OPEN' });
      const res = await s.send('post', `/service-requests/${id}/return`, { date: '2026-10-20' }).expect(200);
      expect(res.body).toMatchObject({ status: 'IN_PROGRESS' });
    });

    it('시작하지 않고 끝낸 접수를 다시 열면 접수로 돌아간다', async () => {
      const s = await setup();
      const { id } = await s.received();
      await s.send('post', `/service-requests/${id}/complete`).expect(200);
      await s.send('post', `/service-requests/${id}/start`).expect(409);
      const opened = await s.send('post', `/service-requests/${id}/reopen`).expect(200);
      expect(opened.body).toMatchObject({ status: 'OPEN', startedAt: null });
    });
  });

  // 검정 토너 5개와 드럼 1개가 있고, AS 한 건을 접수했다
  async function setupParts() {
    const s = await setup();
    const category = await s.make('/product-categories', { name: '소모품' });
    const consumable = async (name: string, quantity: number) => {
      const { id } = await s.make('/products', {
        name,
        categoryId: category.id,
        productType: 'CONSUMABLE',
        trackingType: 'QUANTITY',
        unit: 'PIECE',
        isSellable: true,
        defaultSalePrice: 30000,
      });
      await s.make(`/stocks/${id}/receipts`, { quantity });
      return id;
    };
    const toner = await consumable('검정 토너', 5);
    const drum = await consumable('드럼', 1);
    const { id } = await s.received();
    const visit = (parts: unknown, as = s.token) =>
      s.send('post', `/service-requests/${id}/visits`, { visitedOn: '2026-12-05', work: '토너 교환', parts }, as);
    // 재고 수량. 이력 합계와 늘 같아야 한다
    const stockOf = async (productId: string) => {
      const { quantity } = await t.prisma.inventoryStock.findUniqueOrThrow({ where: { productId } });
      const sum = await t.prisma.stockMovement.aggregate({ where: { productId }, _sum: { quantityDelta: true } });
      expect(sum._sum.quantityDelta).toBe(quantity);
      return quantity;
    };
    const lastMovement = (productId: string) =>
      t.prisma.stockMovement.findFirst({ where: { productId }, orderBy: { createdAt: 'desc' } });
    return { ...s, id, toner, drum, visit, stockOf, lastMovement };
  }

  describe('쓴 소모품', () => {
    it('직원이 방문 기록에 쓴 소모품을 적으면 재고가 줄고, 기록을 지우면 돌아온다', async () => {
      const s = await setupParts();
      const staff = await t.newMember(s.companyId, 'STAFF');
      const parts = [
        { productId: s.drum, quantity: 1 },
        { productId: s.toner, quantity: 2 },
      ];
      const { visits } = (await s.visit(parts, staff).expect(201)).body as ServiceRequestDetail;
      expect(visits).toMatchObject([
        {
          work: '토너 교환',
          parts: [
            { product: { id: s.toner, name: '검정 토너', unit: 'PIECE' }, quantity: 2 },
            { product: { id: s.drum, name: '드럼' }, quantity: 1 },
          ],
        },
      ]);
      expect([await s.stockOf(s.toner), await s.stockOf(s.drum)]).toEqual([3, 0]);
      expect(await s.lastMovement(s.toner)).toMatchObject({
        reason: 'SERVICE_USE',
        sourceId: visits[0].id,
        quantityDelta: -2,
        memo: 'AS 서윤치과',
      });

      // 다른 방문에서 쓴 것은 그대로 둔다
      await s.visit([{ productId: s.toner, quantity: 1 }]).expect(201);
      const path = `/service-requests/${s.id}/visits/${visits[0].id}`;
      const removed = (await s.send('delete', path, {}, staff).expect(200)).body as ServiceRequestDetail;
      expect(removed.visits).toMatchObject([{ parts: [{ quantity: 1 }] }]);
      expect([await s.stockOf(s.toner), await s.stockOf(s.drum)]).toEqual([4, 1]);
      expect(await s.lastMovement(s.toner)).toMatchObject({ reason: 'SERVICE_USE_CANCEL', quantityDelta: 2 });
      await s.send('delete', path).expect(404);
      expect(await s.stockOf(s.toner)).toBe(4);
    });

    it('쓴 소모품이 없으면 재고가 그대로다', async () => {
      const s = await setupParts();
      expect((await s.visit(undefined).expect(201)).body).toMatchObject({ visits: [{ parts: [] }] });
      await s.visit([]).expect(201);
      expect(await s.stockOf(s.toner)).toBe(5);
    });

    it('하나라도 재고가 부족하면 방문 기록도 재고도 바뀌지 않는다', async () => {
      const s = await setupParts();
      const res = await s
        .visit([
          { productId: s.toner, quantity: 1 },
          { productId: s.drum, quantity: 2 },
        ])
        .expect(400);
      expect((res.body as { message: string }).message).toBe('드럼: 재고가 부족합니다 (지금 1개)');
      expect((await s.get(s.id)).visits).toEqual([]);
      expect([await s.stockOf(s.toner), await s.stockOf(s.drum)]).toEqual([5, 1]);
    });

    it('한 대씩 관리하는 품목, 단종한 품목, 다른 회사 품목, 겹친 품목, 0개는 400', async () => {
      const s = await setupParts();
      const other = await setupParts();
      const one = { productId: s.toner, quantity: 1 };
      await s.visit([{ productId: s.product.id, quantity: 1 }]).expect(400);
      await s.visit([{ productId: other.toner, quantity: 1 }]).expect(400);
      await s.visit([one, one]).expect(400);
      await s.visit([{ productId: s.toner, quantity: 0 }]).expect(400);
      await s.visit([null]).expect(400);
      await s.visit(null).expect(400);
      await s.send('patch', `/products/${s.toner}/status`, { status: 'DISCONTINUED' }).expect(200);
      await s.visit([one]).expect(400);
      expect([await s.stockOf(s.toner), await other.stockOf(other.toner)]).toEqual([5, 5]);
    });

    it('같은 소모품을 동시에 써도 있는 만큼만 나가고, 동시에 지워도 한 번만 돌아온다', async () => {
      const s = await setupParts();
      const results = await Promise.all(
        Array.from({ length: 4 }, () => s.visit([{ productId: s.toner, quantity: 2 }])),
      );
      expect(results.map((res) => res.status).sort()).toEqual([201, 201, 400, 400]);
      expect(await s.stockOf(s.toner)).toBe(1);
      const { visits } = await s.get(s.id);
      const path = `/service-requests/${s.id}/visits/${visits[0].id}`;
      const removed = await Promise.all([s.send('delete', path), s.send('delete', path)]);
      expect(removed.map((res) => res.status).sort()).toEqual([200, 404]);
      expect(await s.stockOf(s.toner)).toBe(3);
    });
  });

  describe('청구금액', () => {
    async function setupCharge() {
      const s = await setupParts();
      const { id } = await s.received();
      const act = (path: string, data: Body = {}) => s.send('post', `/service-requests/${id}${path}`, data);
      const visit = async (parts: unknown) =>
        (await act('/visits', { visitedOn: '2026-12-05', work: '토너 교환', parts }).expect(201))
          .body as ServiceRequestDetail;
      const charge = (data: Body, as = s.token) => s.send('put', `/service-requests/${id}/charge`, data, as);
      return { ...s, id, act, visit, charge };
    }

    it('수리비와 쓴 소모품을 더하고, 부가세를 붙이거나 뺀다', async () => {
      const s = await setupCharge();
      const staff = await t.newMember(s.companyId, 'STAFF');
      expect(await s.get(s.id)).toMatchObject({ laborFee: 0, hasVat: true, vatIncluded: false, totalAmount: 0 });

      // 단가를 적지 않으면 품목의 판매가, 0원이면 무상
      const visited = await s.visit([
        { productId: s.toner, quantity: 2 },
        { productId: s.drum, quantity: 1, unitPrice: 0 },
      ]);
      const [toner, drum] = visited.visits[0].parts;
      expect(toner).toMatchObject({ quantity: 2, unitPrice: 30000, amount: 60000 });
      expect(drum).toMatchObject({ unitPrice: 0, amount: 0 });
      expect(visited).toMatchObject({ supplyAmount: 60000, vatAmount: 6000, totalAmount: 66000 });

      const parts = [{ id: toner.id, unitPrice: 25000 }];
      expect((await s.charge({ laborFee: 40000, hasVat: true, parts }, staff).expect(200)).body).toMatchObject({
        laborFee: 40000,
        supplyAmount: 90000,
        vatAmount: 9000,
        totalAmount: 99000,
      });
      const withoutVat = await s.charge({ laborFee: 40000, hasVat: false, parts: [] }).expect(200);
      expect(withoutVat.body).toMatchObject({ supplyAmount: 90000, vatAmount: 0, totalAmount: 90000 });
      // 재고는 방문을 기록할 때 한 번만 빠진다
      expect(await s.stockOf(s.toner)).toBe(3);

      const removed = await s.send('delete', `/service-requests/${s.id}/visits/${visited.visits[0].id}`).expect(200);
      expect(removed.body).toMatchObject({ laborFee: 40000, totalAmount: 40000 });
    });

    it('회사가 부가세 포함으로 정했으면 적은 금액에서 부가세를 떼고, 설정을 바꿔도 접수한 AS는 그대로다', async () => {
      const s = await setupParts();
      const setIncluded = (saleVatIncluded: boolean) =>
        t.prisma.company.update({ where: { id: s.companyId }, data: { saleVatIncluded } });
      await setIncluded(true);
      const { id } = await s.received();
      await setIncluded(false);
      const res = await s.send('put', `/service-requests/${id}/charge`, { laborFee: 11000, hasVat: true, parts: [] });
      expect(res.body).toMatchObject({ vatIncluded: true, supplyAmount: 10000, vatAmount: 1000, totalAmount: 11000 });
    });

    it('임대 장비의 AS는 소모품 단가를 0원으로 시작한다', async () => {
      const base = await setupParts();
      const { id } = await base.received({ rentalItemId: base.item1.id });
      const body = { visitedOn: '2026-12-05', work: '토너 교환', parts: [{ productId: base.toner, quantity: 1 }] };
      const res = await base.send('post', `/service-requests/${id}/visits`, body).expect(201);
      expect(res.body).toMatchObject({ visits: [{ parts: [{ unitPrice: 0, amount: 0 }] }], totalAmount: 0 });
    });

    it('완료하면 받을 돈이 있을 때만 결제 기한이 생기고, 다시 열면 없어진다', async () => {
      const s = await setupCharge();
      await t.prisma.partner.update({ where: { id: s.partner.id }, data: { defaultPaymentDay: 1 } });
      await s.charge({ laborFee: 10000, hasVat: true, parts: [] }).expect(200);
      // 결제일이 오늘보다 앞이면 오늘까지로 한다
      await t.prisma.company.update({ where: { id: s.companyId }, data: { paymentDueMonth: 'SAME_MONTH' } });
      const done = (await s.act('/complete').expect(200)).body as ServiceRequestDetail;
      expect(done.dueDate).toBe(`${todayInKorea()}T00:00:00.000Z`);
      await s.charge({ laborFee: 0, hasVat: true, parts: [] }).expect(409);
      expect((await s.act('/reopen').expect(200)).body).toMatchObject({ dueDate: null, totalAmount: 11000 });
      expect((await s.act('/cancel').expect(200)).body).toMatchObject({ dueDate: null });
      await s.act('/reopen').expect(200);
      await s.charge({ laborFee: 0, hasVat: true, parts: [] }).expect(200);
      expect((await s.act('/complete').expect(200)).body).toMatchObject({ dueDate: null, totalAmount: 0 });
    });

    it('잘못된 금액이나 다른 접수의 소모품이면 바꾸지 않는다', async () => {
      const s = await setupCharge();
      const other = await setupCharge();
      const { visits } = await other.visit([{ productId: other.toner, quantity: 1 }]);
      await s.charge({ laborFee: -1, hasVat: true, parts: [] }).expect(400);
      await s.charge({ laborFee: 1000, parts: [] }).expect(400);
      await s.charge({ laborFee: 2_147_483_647, hasVat: true, parts: [] }).expect(400);
      const parts = [{ id: visits[0].parts[0].id, unitPrice: 1 }];
      await s.charge({ laborFee: 1000, hasVat: true, parts }).expect(404);
      await s.charge({ laborFee: 1000, hasVat: true, parts: [parts[0], parts[0]] }).expect(400);
      await s
        .act('/visits', {
          visitedOn: '2026-12-05',
          work: '토너 교환',
          parts: [{ productId: s.toner, quantity: 2, unitPrice: 2_147_483_647 }],
        })
        .expect(400);
      expect(await s.get(s.id)).toMatchObject({ laborFee: 0, totalAmount: 0, visits: [] });
      expect(await s.stockOf(s.toner)).toBe(5);
      await other.send('put', `/service-requests/${s.id}/charge`, { laborFee: 0, hasVat: true, parts: [] }).expect(404);
    });
  });

  describe('회수와 교체', () => {
    // 흑백만 검침하는 장비가 카운터 100으로 나가 있고, 그 장비로 접수했다
    async function setupMetered() {
      const s = await setup();
      const asset3 = await s.make('/assets', { productId: s.product.id });
      const spare = await s.make('/assets', { productId: s.product.id });
      const contract = await s.make('/rental-contracts', {
        partnerId: s.partner.id,
        startDate: '2026-10-01',
        endDate: '2029-09-30',
        items: [{ assetId: asset3.id, monthlyFee: 80000, monoIncluded: 3000, monoUnitFee: 10 }],
      });
      const [item] = contract.items as Created[];
      await s
        .send('post', `/rental-contracts/${contract.id}/dispatch`, {
          date: '2026-10-05',
          items: [{ itemId: item.id, mono: 100 }],
        })
        .expect(201);
      const request = await s.received({ rentalItemId: item.id, symptom: '정착기 고장' });
      const act = (action: 'return' | 'replace' | 'complete', body: Body = {}, as = s.token) =>
        s.send('post', `/service-requests/${request.id}/${action}`, body, as);
      const contractOf = async () =>
        (await call('get', `/rental-contracts/${contract.id}`, s.token, s.companyId).expect(200)).body as Body;
      const history = (assetId: string) =>
        t.prisma.assetStatusHistory.findFirst({ where: { assetId }, orderBy: { createdAt: 'desc' } });
      const status = async (assetId: string) =>
        (await t.prisma.asset.findUniqueOrThrow({ where: { id: assetId } })).status;
      return { ...s, asset3, spare, contract, item, request, act, contractOf, history, status };
    }

    const EXCHANGE = { date: '2026-12-10', returned: { mono: 500 }, dispatched: { mono: 7 } };

    it('직원이 교체하면 계약의 장비도 함께 바뀌고 이력에 증상이 남는다', async () => {
      const s = await setupMetered();
      const staff = await t.newMember(s.companyId, 'STAFF');
      const res = await s.act('replace', { ...EXCHANGE, assetId: s.spare.id }, staff).expect(200);
      expect(res.body).toMatchObject({
        status: 'IN_PROGRESS',
        rentalItem: {
          id: s.item.id,
          asset: { id: s.asset3.id },
          monoIncluded: 3000,
          colorIncluded: null,
          returnedAt: '2026-12-10T00:00:00.000Z',
          monoEnd: 500,
          replacedBy: { asset: { id: s.spare.id }, dispatchedAt: '2026-12-10T00:00:00.000Z', monoStart: 7 },
        },
      });
      expect(await s.contractOf()).toMatchObject({
        status: 'ACTIVE',
        items: [
          { id: s.item.id, asset: { status: 'INSPECTING' } },
          { replacesId: s.item.id, monthlyFee: 80000, asset: { id: s.spare.id, status: 'RENTED' } },
        ],
      });
      expect(await s.history(s.asset3.id)).toMatchObject({ reason: '교체: 정착기 고장', sourceId: s.contract.id });
      expect(await s.history(s.spare.id)).toMatchObject({ reason: '교체: 정착기 고장' });
    });

    it('마지막 검침을 함께 보여 주고, 그보다 작은 카운터나 빠른 날짜로는 회수할 수 없다', async () => {
      const s = await setupMetered();
      expect((await s.get(s.request.id)).rentalItem).toMatchObject({ lastReading: null });
      const read = (month: string, readOn: string, mono: number) =>
        s.send('post', '/meter-readings', { month, readOn, items: [{ itemId: s.item.id, mono }] }).expect(204);
      await read('2026-10', '2026-10-31', 300);
      await read('2026-11', '2026-11-30', 450);
      const lastReading = { readOn: '2026-11-30T00:00:00.000Z', mono: 450, color: null };
      expect((await s.get(s.request.id)).rentalItem).toMatchObject({ monoStart: 100, lastReading });
      expect(await s.contractOf()).toMatchObject({ items: [{ monoStart: 100, lastReading }] });

      await s.act('return', { date: '2026-12-10', mono: 449 }).expect(400);
      await s.act('return', { date: '2026-11-29', mono: 450 }).expect(400);
      await s.act('return', { date: '2026-12-10', mono: 450 }).expect(200);
    });

    it('직원이 장비만 먼저 회수하고, 나중에 대체 장비를 보낸다', async () => {
      const s = await setupMetered();
      const staff = await t.newMember(s.companyId, 'STAFF');
      await s.act('return', { date: '2026-12-10' }, staff).expect(400);
      await s.act('return', { date: '2026-12-10', mono: 99 }, staff).expect(400);
      const returned = await s.act('return', { date: '2026-12-10', mono: 500 }, staff).expect(200);
      expect(returned.body).toMatchObject({
        rentalItem: { returnedAt: '2026-12-10T00:00:00.000Z', monoEnd: 500, terminatedAt: null, replacedBy: null },
      });
      expect(await s.contractOf()).toMatchObject({ status: 'ACTIVE' });
      expect(await s.history(s.asset3.id)).toMatchObject({ toStatus: 'INSPECTING', reason: 'AS 회수: 정착기 고장' });
      await s.act('return', { date: '2026-12-10', mono: 500 }, staff).expect(400);

      const body = { date: '2026-12-12', assetId: s.spare.id, dispatched: { mono: 7 } };
      const sent = await s.act('replace', body, staff).expect(200);
      expect(sent.body).toMatchObject({
        rentalItem: { replacedBy: { asset: { id: s.spare.id }, dispatchedAt: '2026-12-12T00:00:00.000Z' } },
      });
      await s.act('replace', body, staff).expect(400);
    });

    it('수리한 같은 장비를 다시 보낸다', async () => {
      const s = await setupMetered();
      await s.act('return', { date: '2026-12-10', mono: 500 }).expect(200);
      const body = { date: '2026-12-12', assetId: s.asset3.id, dispatched: { mono: 505 } };
      // 점검을 마치기 전에는 나갈 수 없다
      await s.act('replace', body).expect(400);
      await s.send('post', `/assets/${s.asset3.id}/status`, { status: 'AVAILABLE' }).expect(201);
      await s.act('replace', body).expect(200);
      expect(await s.status(s.asset3.id)).toBe('RENTED');
    });

    it('증상이 길어도 처리되고, 새 장비가 잘못되면 회수도 남지 않는다', async () => {
      const s = await setupMetered();
      await s.send('patch', `/service-requests/${s.request.id}`, { symptom: '가'.repeat(500) }).expect(200);
      await s.act('replace', { ...EXCHANGE, assetId: s.spare.id, dispatched: {} }).expect(400);
      expect(await s.status(s.asset3.id)).toBe('RENTED');
      await s.act('replace', { ...EXCHANGE, assetId: s.spare.id }).expect(200);
    });

    it('끝난 접수, 임대 장비가 없는 접수, 다른 회사의 접수와 장비로는 할 수 없다', async () => {
      const s = await setupMetered();
      const back = { date: '2026-12-10', mono: 500 };
      const general = await s.received();
      await s.send('post', `/service-requests/${general.id}/return`, back).expect(400);
      await s.send('post', `/service-requests/${general.id}/replace`, { ...EXCHANGE, assetId: s.spare.id }).expect(400);

      const other = await setup();
      const path = `/service-requests/${s.request.id}`;
      await other.send('post', `${path}/return`, back).expect(404);
      await other.send('post', `${path}/replace`, { ...EXCHANGE, assetId: s.spare.id }).expect(404);
      await s.act('replace', { ...EXCHANGE, assetId: other.asset1.id }).expect(404);

      await s.act('complete').expect(200);
      await s.act('return', back).expect(409);
      await s.act('replace', { ...EXCHANGE, assetId: s.spare.id }).expect(409);
      expect(await s.status(s.asset3.id)).toBe('RENTED');
    });
  });

  describe('조회', () => {
    it('최근에 접수한 순으로 보여 주고 상태, 담당, 거래처, 장비, 검색어로 찾는다', async () => {
      const s = await setup();
      const other = await s.make('/partners', { partyType: 'BUSINESS', name: '한빛상사' });
      const first = await s.received({ rentalItemId: s.item1.id, assigneeMemberId: s.memberId });
      const second = await s.received({ partnerId: other.id, symptom: '토너 교체' });
      await s.send('post', `/service-requests/${second.id}/complete`).expect(200);

      expect(await s.ids()).toEqual([second.id, first.id]);
      expect(await s.ids('size=1&page=2')).toEqual([first.id]);
      expect(await s.ids('status=OPEN')).toEqual([first.id]);
      expect(await s.ids('status=DONE')).toEqual([second.id]);
      expect(await s.ids(`assigneeMemberId=${s.memberId}`)).toEqual([first.id]);
      expect(await s.ids(`partnerId=${other.id}`)).toEqual([second.id]);
      expect(await s.ids(`assetId=${s.asset1.id}`)).toEqual([first.id]);
      expect(await s.ids(`q=${encodeURIComponent('한빛')}`)).toEqual([second.id]);
      expect(await s.ids(`q=${encodeURIComponent('종이')}`)).toEqual([first.id]);
      expect(await s.ids('q=sn-1')).toEqual([first.id]);
    });

    it('끝나지 않은 접수는 날짜를 안 정한 것부터, 그다음은 방문 예정일이 빠른 순으로 보여 준다', async () => {
      const s = await setup();
      const late = await s.received({ visitDueOn: '2026-12-28' });
      const none = await s.received();
      const early = await s.received({ visitDueOn: '2026-12-23' });
      expect(await s.ids('status=OPEN')).toEqual([none.id, early.id, late.id]);
      expect(await s.ids()).toEqual([early.id, none.id, late.id]);

      await s.send('post', `/service-requests/${early.id}/start`).expect(200);
      const done = await s.received();
      await s.send('post', `/service-requests/${done.id}/complete`).expect(200);
      expect(await s.ids('status=OPEN')).toEqual([none.id, late.id]);
      expect(await s.ids('status=IN_PROGRESS')).toEqual([early.id]);
      expect(await s.ids('status=UNFINISHED')).toEqual([none.id, early.id, late.id]);
      await call('get', '/service-requests?status=NOPE', s.token, s.companyId).expect(400);
    });

    it('접수할 때 고를 장비로 그 거래처에 나가 있는 것만 보여 준다', async () => {
      const s = await setup();
      const other = await setup();
      const rented = (partnerId: string, companyId = s.companyId, token = s.token) =>
        call('get', `/service-requests/rented-items?partnerId=${partnerId}`, token, companyId);
      const res = await rented(s.partner.id).expect(200);
      expect(res.body).toMatchObject([
        { id: s.item1.id, asset: { id: s.asset1.id, serialNo: 'SN-1' }, site: { name: '접수처' } },
      ]);
      expect(res.body).toHaveLength(1);
      expect((await rented(s.partner.id, other.companyId, other.token).expect(200)).body).toEqual([]);
      await s.move('/return', { date: '2026-10-20', items: [{ itemId: s.item1.id }] }).expect(201);
      expect((await rented(s.partner.id).expect(200)).body).toEqual([]);
      await rented('x').expect(400);
    });

    it('장비를 반납한 뒤에도 지난 접수가 남는다', async () => {
      const s = await setup();
      const { id } = await s.received({ rentalItemId: s.item1.id });
      await s.move('/return', { date: '2026-10-20', items: [{ itemId: s.item1.id }] }).expect(201);
      expect(await s.ids(`assetId=${s.asset1.id}`)).toEqual([id]);
      await s.send('patch', `/service-requests/${id}`, { rentalItemId: s.item1.id, symptom: '회수함' }).expect(200);
    });
  });

  it('다른 회사의 거래처와 직원으로 접수할 수 없고, 다른 회사의 접수는 404', async () => {
    const a = await setup();
    const b = await setup();
    await b.receive({ partnerId: a.partner.id }).expect(404);
    await b.receive({ rentalItemId: a.item1.id }).expect(400);
    await b.receive({ assigneeMemberId: a.memberId }).expect(400);

    const { id } = await a.received();
    expect(await b.ids()).toEqual([]);
    await call('get', `/service-requests/${id}`, b.token, b.companyId).expect(404);
    await b.send('patch', `/service-requests/${id}`, { symptom: '줄 생김' }).expect(404);
    await b.send('post', `/service-requests/${id}/start`).expect(404);
    await b.send('post', `/service-requests/${id}/complete`).expect(404);
    await b.send('post', `/service-requests/${id}/visits`, { visitedOn: '2026-12-05', work: '점검' }).expect(404);
    await a.send('post', `/service-requests/${id}/complete`).expect(200);
    await b.send('post', `/service-requests/${id}/reopen`).expect(404);
  });
});
