import { createCompanyApp, type CompanyApp } from './helpers/company-app.js';

describe('재고 (e2e)', () => {
  let t: CompanyApp;
  let call: CompanyApp['call'];

  // 회사와 수량 품목(토너), 한 대씩 품목(복합기)을 만든다
  async function setup() {
    const company = await t.newCompany();
    const { token, companyId } = company;
    const category = await call('post', '/product-categories', token, companyId).send({ name: '소모품' }).expect(201);
    const categoryId = (category.body as { id: string }).id;
    const toner = await call('post', '/products', token, companyId)
      .send({
        name: '검정 토너',
        categoryId,
        productType: 'CONSUMABLE',
        trackingType: 'QUANTITY',
        unit: 'PIECE',
        isSellable: true,
        defaultSalePrice: 30000,
      })
      .expect(201);
    const machine = await call('post', '/products', token, companyId)
      .send({
        name: '복합기',
        categoryId,
        productType: 'EQUIPMENT',
        trackingType: 'SERIAL',
        unit: 'DEVICE',
        isRentable: true,
      })
      .expect(201);
    return {
      ...company,
      tonerId: (toner.body as { id: string }).id,
      machineId: (machine.body as { id: string }).id,
    };
  }

  function adjust(token: string, companyId: string, productId: string, body: Record<string, unknown>) {
    return call('post', `/stocks/${productId}/adjustments`, token, companyId).send(body);
  }

  function receive(token: string, companyId: string, productId: string, body: Record<string, unknown>) {
    return call('post', `/stocks/${productId}/receipts`, token, companyId).send(body);
  }

  // 재고 수량과 입출고 이력 합계
  async function totals(productId: string) {
    const stock = await t.prisma.inventoryStock.findUnique({ where: { productId } });
    const sum = await t.prisma.stockMovement.aggregate({ where: { productId }, _sum: { quantityDelta: true } });
    return { quantity: stock?.quantity ?? 0, sum: sum._sum.quantityDelta ?? 0 };
  }

  beforeAll(async () => {
    t = await createCompanyApp();
    ({ call } = t);
  });

  afterAll(async () => {
    await t.close();
  });

  it('현황에는 수량 품목만 나오고, 입출고가 없으면 0개', async () => {
    const { token, companyId, tonerId } = await setup();
    const res = await call('get', '/stocks', token, companyId).expect(200);
    expect(res.body).toMatchObject({
      total: 1,
      items: [{ product: { id: tonerId, unit: 'PIECE', category: { name: '소모품' } }, quantity: 0 }],
    });
  });

  it('입고하면서 단가를 적으면 품목의 최종매입단가가 바뀌고, 안 적으면 그대로다', async () => {
    const { token, companyId, tonerId } = await setup();
    const lastPrice = async () =>
      (await t.prisma.product.findUniqueOrThrow({ where: { id: tonerId } })).lastPurchasePrice;
    await receive(token, companyId, tonerId, { quantity: 5 }).expect(201);
    expect(await lastPrice()).toBeNull();
    await receive(token, companyId, tonerId, { quantity: 5, unitPrice: 30_000 }).expect(201);
    expect(await lastPrice()).toBe(30_000);
    await receive(token, companyId, tonerId, { quantity: 5 }).expect(201);
    expect(await lastPrice()).toBe(30_000);
    await receive(token, companyId, tonerId, { quantity: 1, unitPrice: -1 }).expect(400);
    const other = await t.newCompany();
    await receive(other.token, other.companyId, tonerId, { quantity: 1, unitPrice: 1 }).expect(404);
    expect(await lastPrice()).toBe(30_000);
  });

  it('기초 입력·조정·폐기로 수량이 바뀌고 이력이 최신순으로 쌓인다', async () => {
    const { token, companyId, tonerId, memberId } = await setup();
    const first = await adjust(token, companyId, tonerId, {
      reason: 'ADJUSTMENT',
      quantityDelta: 10,
      memo: ' 기초 재고 ',
    }).expect(201);
    expect(first.body).toMatchObject({ product: { id: tonerId, defaultSalePrice: 30000 }, quantity: 10 });
    await adjust(token, companyId, tonerId, { reason: 'ADJUSTMENT', quantityDelta: -2, memo: '실사 결과' }).expect(201);
    await adjust(token, companyId, tonerId, { reason: 'DISPOSAL', quantityDelta: -3 }).expect(201);

    const stock = await call('get', `/stocks/${tonerId}`, token, companyId).expect(200);
    expect(stock.body).toMatchObject({ quantity: 5 });
    const movements = await call('get', `/stocks/${tonerId}/movements`, token, companyId).expect(200);
    expect(movements.body).toMatchObject({
      total: 3,
      items: [
        { reason: 'DISPOSAL', quantityDelta: -3, memo: null, sourceType: 'MANUAL' },
        { reason: 'ADJUSTMENT', quantityDelta: -2, memo: '실사 결과' },
        {
          reason: 'ADJUSTMENT',
          quantityDelta: 10,
          memo: '기초 재고',
          actorMember: { id: memberId, user: { name: '김대표' } },
        },
      ],
    });
    expect(await totals(tonerId)).toEqual({ quantity: 5, sum: 5 });
  });

  it('직원이 입고하면 지금 재고에 더해지고, 이력에 넣은 사람과 함께 남는다', async () => {
    const { token, companyId, tonerId } = await setup();
    await adjust(token, companyId, tonerId, { reason: 'ADJUSTMENT', quantityDelta: 3 }).expect(201);
    const staff = await t.newMember(companyId, 'STAFF');
    const res = await receive(staff, companyId, tonerId, { quantity: 10, memo: ' 토너상사 ' }).expect(201);
    expect(res.body).toMatchObject({ product: { id: tonerId }, quantity: 13 });
    const movements = await call('get', `/stocks/${tonerId}/movements`, staff, companyId).expect(200);
    expect((movements.body as { items: unknown[] }).items[0]).toMatchObject({
      reason: 'PURCHASE',
      sourceType: 'MANUAL',
      quantityDelta: 10,
      memo: '토너상사',
      actorMember: { user: { name: '이직원' } },
    });
    expect(await totals(tonerId)).toEqual({ quantity: 13, sum: 13 });
  });

  it('입고는 1개 이상 정수만, 한 대씩 관리하는 품목이나 다른 회사 품목은 404', async () => {
    const { token, companyId, tonerId, machineId } = await setup();
    for (const quantity of [0, -1, 1.5, 100_001, undefined]) {
      await receive(token, companyId, tonerId, { quantity }).expect(400);
    }
    await receive(token, companyId, machineId, { quantity: 1 }).expect(404);
    const other = await setup();
    await receive(token, companyId, other.tonerId, { quantity: 1 }).expect(404);
    expect(await totals(tonerId)).toEqual({ quantity: 0, sum: 0 });
  });

  it('음수가 되는 조정·폐기, 늘리는 폐기, 0개, 매입 사유는 400', async () => {
    const { token, companyId, tonerId } = await setup();
    await adjust(token, companyId, tonerId, { reason: 'ADJUSTMENT', quantityDelta: 2 }).expect(201);
    await adjust(token, companyId, tonerId, { reason: 'ADJUSTMENT', quantityDelta: -3 }).expect(400);
    await adjust(token, companyId, tonerId, { reason: 'DISPOSAL', quantityDelta: -3 }).expect(400);
    await adjust(token, companyId, tonerId, { reason: 'DISPOSAL', quantityDelta: 1 }).expect(400);
    await adjust(token, companyId, tonerId, { reason: 'ADJUSTMENT', quantityDelta: 0 }).expect(400);
    await adjust(token, companyId, tonerId, { reason: 'PURCHASE', quantityDelta: 1 }).expect(400);
    expect(await totals(tonerId)).toEqual({ quantity: 2, sum: 2 });
  });

  it('한 대씩 관리하는 품목은 재고가 없다 (404)', async () => {
    const { token, companyId, machineId } = await setup();
    await call('get', `/stocks/${machineId}`, token, companyId).expect(404);
    await adjust(token, companyId, machineId, { reason: 'ADJUSTMENT', quantityDelta: 1 }).expect(404);
  });

  it('직원은 조정·폐기를 할 수 없다 (403)', async () => {
    const { companyId, tonerId } = await setup();
    const staff = await t.newMember(companyId, 'STAFF');
    await call('get', `/stocks/${tonerId}/movements`, staff, companyId).expect(200);
    await adjust(staff, companyId, tonerId, { reason: 'ADJUSTMENT', quantityDelta: 1 }).expect(403);
    const manager = await t.newMember(companyId, 'MANAGER');
    await adjust(manager, companyId, tonerId, { reason: 'ADJUSTMENT', quantityDelta: 1 }).expect(201);
  });

  it('동시에 조정해도 수량이 이력 합계와 같다', async () => {
    const { token, companyId, tonerId } = await setup();
    await adjust(token, companyId, tonerId, { reason: 'ADJUSTMENT', quantityDelta: 5 }).expect(201);
    // 있는 재고(5개)보다 많이 줄이는 요청을 한꺼번에 보내 일부는 재고 부족으로 거절된다
    const results = await Promise.all(
      Array.from({ length: 8 }, (_, i) =>
        adjust(token, companyId, tonerId, { reason: 'DISPOSAL', quantityDelta: i % 2 ? -1 : -2 }),
      ),
    );
    const { quantity, sum } = await totals(tonerId);
    expect(quantity).toBe(sum);
    expect(quantity).toBeGreaterThanOrEqual(0);
    expect(results.filter((r) => r.status === 201).length).toBeGreaterThan(0);
  });

  it('처음 입출고를 동시에 해도 재고 행이 하나만 생긴다', async () => {
    const { token, companyId, tonerId } = await setup();
    const results = await Promise.all(
      Array.from({ length: 5 }, () => adjust(token, companyId, tonerId, { reason: 'ADJUSTMENT', quantityDelta: 1 })),
    );
    expect(results.map((r) => r.status)).toEqual([201, 201, 201, 201, 201]);
    expect(await totals(tonerId)).toEqual({ quantity: 5, sum: 5 });
  });

  it('다른 회사 재고는 목록에 없고 상세·조정·이력은 404', async () => {
    const a = await setup();
    const b = await setup();
    const list = await call('get', '/stocks?q=토너', a.token, a.companyId).expect(200);
    expect((list.body as { items: { product: { id: string } }[] }).items.map((i) => i.product.id)).toEqual([a.tonerId]);
    await call('get', `/stocks/${b.tonerId}`, a.token, a.companyId).expect(404);
    await adjust(a.token, a.companyId, b.tonerId, { reason: 'ADJUSTMENT', quantityDelta: 1 }).expect(404);
    await call('get', `/stocks/${b.tonerId}/movements`, a.token, a.companyId).expect(404);
  });
});
