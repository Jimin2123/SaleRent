import { expect, test, type Route } from '@playwright/test';

import { ACCESS_TOKEN, json, ME, mockApi } from './mockApi.ts';

const PRODUCT = {
  id: 'toner-1',
  name: '검정 토너',
  spec: 'C3530용',
  unit: 'PIECE',
  status: 'ACTIVE',
  category: { id: 'cat-1', name: '토너', parent: { id: 'cat-0', name: '소모품' } },
};

function movement(id: string, quantityDelta: number, reason: string, memo: string | null = null) {
  return {
    id,
    quantityDelta,
    reason,
    memo,
    createdAt: '2026-12-21T01:00:00.000Z',
    actorMember: { id: 'member-1', user: { name: '홍길동' } },
  };
}

const listOf = (items: unknown[], total = items.length) => json({ items, total, page: 1, size: 20 });

const loggedIn = {
  'POST /auth/refresh': json({ accessToken: ACCESS_TOKEN }),
  'GET /product-categories': json([]),
};

const staff = { 'GET /auth/me': json({ ...ME, memberships: [{ ...ME.memberships[0], role: 'STAFF' }] }) };

test('재고 현황에 수량이 보이고 검색·필터 조건으로 다시 부른다', async ({ page }) => {
  const queries: URLSearchParams[] = [];
  await mockApi(page, {
    ...loggedIn,
    'GET /stocks': (route: Route) => {
      queries.push(new URL(route.request().url()).searchParams);
      return listOf([{ product: PRODUCT, quantity: 1200 }])(route);
    },
  });

  await page.goto('/');
  await page.getByRole('link', { name: '재고' }).click();
  const row = page.getByRole('row', { name: /검정 토너/ });
  await expect(row).toContainText('C3530용');
  await expect(row).toContainText('소모품 > 토너');
  await expect(row).toContainText('1,200개');

  await page.getByLabel('상태').selectOption('DISCONTINUED');
  await expect.poll(() => queries.at(-1)?.get('status')).toBe('DISCONTINUED');
  await page.getByLabel('재고 검색').fill('토너');
  await page.getByRole('main').getByRole('button', { name: '검색', exact: true }).click();
  await expect.poll(() => queries.at(-1)?.get('q')).toBe('토너');
});

test('실제 수량으로 기초 재고를 넣고, 폐기하면 이력이 쌓인다', async ({ page }) => {
  let quantity = 0;
  let movements: ReturnType<typeof movement>[] = [];
  const bodies: Record<string, unknown>[] = [];
  await mockApi(page, {
    ...loggedIn,
    'GET /stocks/toner-1': (route: Route) => route.fulfill({ json: { product: PRODUCT, quantity } }),
    'GET /stocks/toner-1/movements': (route: Route) => listOf(movements)(route),
    'POST /stocks/toner-1/adjustments': (route: Route) => {
      const body = route.request().postDataJSON() as { quantityDelta: number; reason: string; memo?: string };
      bodies.push(body);
      quantity += body.quantityDelta;
      movements = [movement(`m${bodies.length}`, body.quantityDelta, body.reason, body.memo ?? null), ...movements];
      return route.fulfill({ status: 201, json: { product: PRODUCT, quantity } });
    },
  });

  await page.goto('/stocks/toner-1');
  await expect(page.getByText('입출고 이력이 없습니다')).toBeVisible();
  // 재고가 0이면 폐기할 수 없다
  await expect(page.getByRole('button', { name: '폐기' })).toBeDisabled();

  await page.getByRole('button', { name: '조정' }).click();
  await page.getByLabel('실제 수량').fill('0');
  await page.getByRole('button', { name: '조정' }).last().click();
  await expect(page.getByLabel('실제 수량')).toHaveAccessibleDescription('지금 수량과 같아요');
  await page.getByLabel('실제 수량').fill('10');
  await page.getByLabel('메모').fill('기초 재고');
  await page.getByRole('button', { name: '조정' }).last().click();
  await expect(page.getByRole('row', { name: /조정/ })).toContainText('+10');
  await expect(page.getByRole('main')).toContainText('10개');

  await page.getByRole('button', { name: '폐기' }).click();
  await page.getByLabel('폐기 수량').fill('11');
  await page.getByRole('button', { name: '폐기' }).last().click();
  await expect(page.getByLabel('폐기 수량')).toHaveAccessibleDescription('지금 수량(10개)보다 많이 폐기할 수 없어요');
  await page.getByLabel('폐기 수량').fill('3');
  await page.getByRole('button', { name: '폐기' }).last().click();
  await expect(page.getByRole('row', { name: /폐기/ })).toContainText('-3');

  expect(bodies).toEqual([
    { reason: 'ADJUSTMENT', quantityDelta: 10, memo: '기초 재고' },
    { reason: 'DISPOSAL', quantityDelta: -3 },
  ]);
});

test('실제 수량이 적으면 줄이는 조정으로 보낸다', async ({ page }) => {
  let body: Record<string, unknown> | undefined;
  await mockApi(page, {
    ...loggedIn,
    'GET /stocks/toner-1': json({ product: PRODUCT, quantity: 10 }),
    'GET /stocks/toner-1/movements': listOf([movement('m1', 10, 'ADJUSTMENT')]),
    'POST /stocks/toner-1/adjustments': (route: Route) => {
      body = route.request().postDataJSON() as Record<string, unknown>;
      return route.fulfill({ status: 201, json: { product: PRODUCT, quantity: 7 } });
    },
  });

  await page.goto('/stocks/toner-1');
  await page.getByRole('button', { name: '조정' }).click();
  await page.getByLabel('실제 수량').fill('7');
  await page.getByRole('button', { name: '조정' }).last().click();
  await expect.poll(() => body).toEqual({ reason: 'ADJUSTMENT', quantityDelta: -3 });
});

test('직원도 산 개수만 넣어 입고하고, 이력에 입고로 남는다', async ({ page }) => {
  let quantity = 5;
  let movements: ReturnType<typeof movement>[] = [];
  let body: Record<string, unknown> | undefined;
  await mockApi(page, {
    ...loggedIn,
    ...staff,
    'GET /stocks/toner-1': (route: Route) => route.fulfill({ json: { product: PRODUCT, quantity } }),
    'GET /stocks/toner-1/movements': (route: Route) => listOf(movements)(route),
    'POST /stocks/toner-1/receipts': (route: Route) => {
      body = route.request().postDataJSON() as Record<string, unknown>;
      quantity = 15;
      movements = [movement('m1', 10, 'PURCHASE', '토너상사')];
      return route.fulfill({ status: 201, json: { product: PRODUCT, quantity } });
    },
  });

  await page.goto('/stocks/toner-1');
  await expect(page.getByText('입고로 지금 있는 수량을 넣어 보세요')).toBeVisible();
  await page.getByRole('button', { name: '입고' }).click();
  for (const [value, message] of [
    ['', '1 이상 숫자로 입력하세요'],
    ['0', '1 이상 입력하세요'],
    ['100001', '한 번에 100,000까지 넣을 수 있어요'],
  ]) {
    await page.getByLabel('들어온 수량').fill(value);
    await page.getByRole('button', { name: '입고' }).last().click();
    await expect(page.getByLabel('들어온 수량')).toHaveAccessibleDescription(message);
  }
  expect(body).toBeUndefined();

  await page.getByLabel('들어온 수량').fill('10');
  await page.getByLabel('산 단가').fill('30000');
  await page.getByLabel('메모').fill('토너상사');
  await page.getByRole('button', { name: '입고' }).last().click();
  await expect(page.getByRole('row', { name: /입고/ })).toContainText('+10');
  await expect(page.getByRole('main')).toContainText('15개');
  expect(body).toEqual({ quantity: 10, unitPrice: 30000, memo: '토너상사' });
});

test('직원에게는 조정·폐기 버튼이 보이지 않는다', async ({ page }) => {
  await mockApi(page, {
    ...loggedIn,
    ...staff,
    'GET /stocks/toner-1': json({ product: PRODUCT, quantity: 5 }),
    'GET /stocks/toner-1/movements': listOf([movement('m1', 5, 'ADJUSTMENT', '기초 재고')]),
  });

  await page.goto('/stocks/toner-1');
  await expect(page.getByRole('row', { name: /기초 재고/ })).toContainText('+5');
  await expect(page.getByRole('button', { name: '조정' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '폐기' })).toHaveCount(0);
});
