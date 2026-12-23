import { expect, test, type Route } from '@playwright/test';

import { ACCESS_TOKEN, json, ME, mockApi } from './mockApi.ts';

const CATEGORIES = [
  {
    id: 'cat-mfp',
    name: '복합기',
    sortOrder: 0,
    isActive: true,
    parentId: null,
    children: [{ id: 'cat-color', name: '컬러', sortOrder: 0, isActive: true, parentId: 'cat-mfp' }],
  },
  { id: 'cat-old', name: '팩스', sortOrder: 1, isActive: false, parentId: null, children: [] },
];

const PRODUCT = {
  id: 'product-1',
  name: '컬러 복합기',
  spec: 'A3 / 35ppm',
  productType: 'EQUIPMENT',
  trackingType: 'SERIAL',
  unit: 'DEVICE',
  isRentable: true,
  isSellable: true,
  defaultSalePrice: 1500000,
  lastPurchasePrice: 900000,
  status: 'ACTIVE',
  memo: null,
  categoryId: 'cat-color',
  category: { id: 'cat-color', name: '컬러', parent: { id: 'cat-mfp', name: '복합기' } },
};

// 분류 키워드 검색: 이름이나 대분류 이름에 키워드가 든 사용 중인 분류
const SEARCHABLE = [
  { id: 'cat-mfp', name: '복합기', parent: null },
  { id: 'cat-color', name: '컬러', parent: { id: 'cat-mfp', name: '복합기' } },
];
const searchCategories = (route: Route) => {
  const q = new URL(route.request().url()).searchParams.get('q') ?? '';
  return route.fulfill({ json: SEARCHABLE.filter((c) => c.name.includes(q) || c.parent?.name.includes(q)) });
};

const loggedIn = {
  'POST /auth/refresh': json({ accessToken: ACCESS_TOKEN }),
  'GET /product-categories': json(CATEGORIES),
  'GET /product-categories/search': searchCategories,
  'GET /company/billing-settings': json({ saleVatIncluded: false }),
};

const staff = { 'GET /auth/me': json({ ...ME, memberships: [{ ...ME.memberships[0], role: 'STAFF' }] }) };

const listOf = (items: unknown[], total = items.length) => json({ items, total, page: 1, size: 20 });

const bodyOf = (route: Route) => route.request().postDataJSON() as Record<string, unknown>;

test('목록에 품목이 보이고 검색·필터 조건으로 다시 부른다', async ({ page }) => {
  const queries: URLSearchParams[] = [];
  await mockApi(page, {
    ...loggedIn,
    'GET /products': (route: Route) => {
      queries.push(new URL(route.request().url()).searchParams);
      return listOf([PRODUCT])(route);
    },
  });

  await page.goto('/');
  await page.getByRole('link', { name: '품목' }).click();

  const row = page.getByRole('row', { name: /컬러 복합기/ });
  await expect(row).toContainText('A3 / 35ppm');
  await expect(row).toContainText('복합기 > 컬러');
  await expect(row).toContainText('장비');
  await expect(row).toContainText('한 대씩');
  await expect(row).toContainText('렌탈 · 판매');
  await expect(row).toContainText('1,500,000원');
  await expect(row).toContainText('마진율 40%');
  await expect(row).toContainText('판매중');

  // 필터에는 사용 중지한 분류도 보인다
  await expect(page.getByLabel('분류').locator('option', { hasText: '팩스 (사용 중지)' })).toHaveCount(1);
  await page.getByLabel('분류').selectOption('cat-mfp');
  await expect.poll(() => queries.at(-1)?.get('categoryId')).toBe('cat-mfp');
  await page.getByLabel('종류').selectOption('CONSUMABLE');
  await expect.poll(() => queries.at(-1)?.get('productType')).toBe('CONSUMABLE');
  await page.getByLabel('품목 검색').fill('MFP');
  await page.getByRole('main').getByRole('button', { name: '검색', exact: true }).click();
  await expect.poll(() => queries.at(-1)?.get('q')).toBe('MFP');
  expect(queries.at(-1)?.get('categoryId')).toBe('cat-mfp');
});

test('장비 품목을 등록하면 목록으로 돌아간다', async ({ page }) => {
  let body: Record<string, unknown> | undefined;
  await mockApi(page, {
    ...loggedIn,
    'GET /products': listOf([]),
    'POST /products': (route: Route) => {
      body = bodyOf(route);
      return route.fulfill({ status: 201, json: PRODUCT });
    },
  });

  await page.goto('/products');
  await page.getByRole('link', { name: '품목 등록' }).click();
  await page.getByLabel(/^품목명/).fill(' 컬러 복합기 ');
  // 키워드를 넣고 엔터를 누르면 맞는 분류가 뜨고, 폼은 제출되지 않는다
  await page.getByLabel(/^분류/).fill('복합기');
  await page.getByLabel(/^분류/).press('Enter');
  await expect(page.getByRole('list', { name: '찾은 분류' }).getByRole('button')).toHaveText([
    '복합기',
    '복합기 > 컬러',
  ]);
  await page.getByRole('button', { name: '복합기 > 컬러' }).click();
  await expect(page.getByText('복합기 > 컬러')).toBeVisible();
  await page.getByLabel('규격').fill('A3 / 35ppm');
  // 단위는 처음에 대로 골라져 있다
  await expect(page.getByLabel(/^단위/)).toHaveValue('DEVICE');
  await page.getByRole('main').getByText('판매', { exact: true }).click();
  await page.getByLabel('기본 판매가 (원)').fill('1500000');
  await page.getByLabel('최종매입단가 (원)').fill('1000000');
  await page.getByRole('button', { name: '등록', exact: true }).click();

  await expect(page).toHaveURL('/products');
  expect(body).toEqual({
    name: '컬러 복합기',
    categoryId: 'cat-color',
    productType: 'EQUIPMENT',
    trackingType: 'SERIAL',
    unit: 'DEVICE',
    isRentable: true,
    isSellable: true,
    spec: 'A3 / 35ppm',
    defaultSalePrice: 1500000,
    lastPurchasePrice: 1000000,
  });
});

test('소모품은 수량 관리로 바뀌고 렌탈을 고를 수 없다', async ({ page }) => {
  let body: Record<string, unknown> | undefined;
  await mockApi(page, {
    ...loggedIn,
    'GET /products': listOf([]),
    'POST /products': (route: Route) => {
      body = bodyOf(route);
      return route.fulfill({ status: 201, json: PRODUCT });
    },
  });

  await page.goto('/products/new');
  await page.getByText('소모품', { exact: true }).click();
  await expect(page.getByRole('radio', { name: '수량' })).toBeChecked();
  await expect(page.getByRole('checkbox', { name: '렌탈' })).toBeDisabled();
  await expect(page.getByRole('checkbox', { name: '렌탈' })).not.toBeChecked();

  // 서비스는 관리 방식을 고르지 않는다
  await page.getByText('서비스', { exact: true }).click();
  await expect(page.getByRole('radio', { name: '수량' })).toBeHidden();
  await page.getByText('소모품', { exact: true }).click();

  await page.getByLabel(/^품목명/).fill('검정 토너');
  await page.getByLabel(/^분류/).fill('복합기');
  await page.getByLabel(/^분류/).press('Enter');
  await page.getByRole('button', { name: '복합기', exact: true }).click();
  await page.getByLabel(/^단위/).selectOption({ label: '박스' });
  await page.getByRole('main').getByText('판매', { exact: true }).click();
  await page.getByRole('button', { name: '등록', exact: true }).click();

  await expect(page).toHaveURL('/products');
  expect(body).toMatchObject({ productType: 'CONSUMABLE', trackingType: 'QUANTITY', isRentable: false });
  expect(body).toMatchObject({ unit: 'BOX' });
});

test('빠진 칸은 그 칸 아래에 알리고, 고치면 지운다', async ({ page }) => {
  const calls = await mockApi(page, loggedIn);

  await page.goto('/products/new');
  await page.getByText('렌탈', { exact: true }).click();
  await page.getByRole('button', { name: '등록', exact: true }).click();

  const name = page.getByLabel(/^품목명/);
  await expect(name).toHaveAccessibleDescription('품목명을 입력하세요');
  await expect(name).toBeFocused();
  await expect(page.getByLabel(/^분류/)).toHaveAccessibleDescription('분류를 고르세요');
  await expect(page.getByText('렌탈과 판매 중 하나 이상 고르세요')).toBeVisible();
  expect(calls).not.toContain('POST /products');

  await name.fill('컬러 복합기');
  await expect(name).not.toHaveAttribute('aria-invalid');
  await page.getByLabel(/^분류/).fill('컬러');
  await page.getByLabel(/^분류/).press('Enter');
  await page.getByRole('button', { name: '복합기 > 컬러' }).click();
  await expect(page.getByText('분류를 고르세요')).toHaveCount(0);
});

test('빈 칸에서 엔터를 누르면 분류 전체가 뜨고 새로 만들기는 없다', async ({ page }) => {
  await mockApi(page, loggedIn);

  await page.goto('/products/new');
  await page.getByLabel(/^분류/).press('Enter');
  await expect(page.getByRole('list', { name: '찾은 분류' }).getByRole('button')).toHaveText([
    '복합기',
    '복합기 > 컬러',
  ]);
  await page.getByRole('button', { name: '복합기', exact: true }).click();
  await expect(page.getByText('복합기', { exact: true })).toBeVisible();
});

test('찾은 분류는 5개까지 보이고 나머지는 스크롤로 본다', async ({ page }) => {
  const many = Array.from({ length: 8 }, (_, i) => ({ id: `cat-${i}`, name: `프린터 ${i + 1}`, parent: null }));
  await mockApi(page, { ...loggedIn, 'GET /product-categories/search': json(many) });

  await page.goto('/products/new');
  await page.getByLabel(/^분류/).press('Enter');
  const list = page.getByRole('list', { name: '찾은 분류' });
  await expect(list.getByRole('button')).toHaveCount(8);
  const rowHeight = await list
    .getByRole('button')
    .first()
    .evaluate((b) => b.getBoundingClientRect().height);
  const { clientHeight, scrollHeight } = await list.evaluate((l) => ({
    clientHeight: l.clientHeight,
    scrollHeight: l.scrollHeight,
  }));
  // 5줄 높이(줄 사이 선 포함)까지만 보이고 나머지는 스크롤
  expect(Math.round(clientHeight / rowHeight)).toBe(5);
  expect(scrollHeight).toBeGreaterThan(clientHeight);
  await list.getByRole('button', { name: '프린터 8' }).click();
  await expect(page.getByText('프린터 8', { exact: true })).toBeVisible();
});

test('맞는 분류가 없으면 키워드로 새 분류를 만들어 바로 고른다', async ({ page }) => {
  let created: Record<string, unknown> | undefined;
  await mockApi(page, {
    ...loggedIn,
    ...staff,
    'POST /product-categories': (route: Route) => {
      created = bodyOf(route);
      return route.fulfill({ status: 201, json: { id: 'cat-printer', name: '프린터', parentId: null } });
    },
  });

  await page.goto('/products/new');
  await page.getByLabel(/^분류/).fill('프린터');
  await page.getByLabel(/^분류/).press('Enter');
  await expect(page.getByText('맞는 분류가 없어요')).toBeVisible();
  await page.getByRole('button', { name: "'프린터' 새 분류로 등록" }).click();
  await expect.poll(() => created).toEqual({ name: '프린터' });
  await expect(page.getByText('프린터', { exact: true })).toBeVisible();

  // 바꾸기를 누르면 다시 찾을 수 있다
  await page.getByRole('button', { name: '분류 바꾸기' }).click();
  await expect(page.getByLabel(/^분류/)).toHaveValue('');
});

test('수정 화면에서 저장하고, 매니저 이상은 단종 처리할 수 있다', async ({ page }) => {
  let saved: Record<string, unknown> | undefined;
  const statuses: unknown[] = [];
  await mockApi(page, {
    ...loggedIn,
    'GET /products': listOf([PRODUCT]),
    'GET /products/product-1': json(PRODUCT),
    'PATCH /products/product-1/status': (route: Route) => {
      statuses.push(bodyOf(route).status);
      return route.fulfill({ json: { ...PRODUCT, status: 'DISCONTINUED' } });
    },
    'PATCH /products/product-1': (route: Route) => {
      saved = bodyOf(route);
      return route.fulfill({ json: PRODUCT });
    },
  });

  await page.goto('/products');
  await page.getByRole('link', { name: '컬러 복합기' }).click();
  await expect(page.getByLabel(/^품목명/)).toHaveValue('컬러 복합기');
  await expect(page.getByText('복합기 > 컬러', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: '단종 처리' }).click();
  await expect.poll(() => statuses).toEqual(['DISCONTINUED']);

  await page.getByLabel('규격').fill('');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page).toHaveURL('/products');
  expect(saved).toMatchObject({ spec: null, memo: null, isRentable: true, isSellable: true });
});

test('마진율은 부가세를 빼고 계산하고, 금액을 고치면 바로 바뀐다', async ({ page }) => {
  let saved: Record<string, unknown> | undefined;
  await mockApi(page, {
    ...loggedIn,
    'GET /company/billing-settings': json({ saleVatIncluded: true }),
    'GET /products': listOf([PRODUCT]),
    'GET /products/product-1': json({ ...PRODUCT, defaultSalePrice: 110000, lastPurchasePrice: 70000 }),
    'PATCH /products/product-1': (route: Route) => {
      saved = bodyOf(route);
      return route.fulfill({ json: PRODUCT });
    },
  });

  await page.goto('/products/product-1/edit');
  // 110,000원에서 부가세 10,000원을 뺀 100,000원 기준
  await expect(page.getByText('마진율 30%')).toBeVisible();
  const purchase = page.getByLabel('최종매입단가 (원)');
  await purchase.fill('125000');
  await expect(page.getByText('마진율 -25%')).toBeVisible();
  await page.getByLabel('기본 판매가 (원)').fill('0');
  await expect(page.getByText(/마진율/)).toHaveCount(0);
  await purchase.fill('천원');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(purchase).toHaveAccessibleDescription('0 이상 정수로 입력하세요 (9자리까지)');
  await purchase.fill('');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page).toHaveURL('/products');
  expect(saved).toMatchObject({ defaultSalePrice: 0, lastPurchasePrice: null });
});

test('직원에게는 단종 버튼이 보이지 않는다', async ({ page }) => {
  await mockApi(page, { ...loggedIn, ...staff, 'GET /products/product-1': json(PRODUCT) });

  await page.goto('/products/product-1/edit');
  await expect(page.getByLabel(/^품목명/)).toHaveValue('컬러 복합기');
  await expect(page.getByRole('button', { name: '단종 처리' })).toHaveCount(0);
});

test('분류 관리에서 대분류·중분류를 추가하고 사용 중지한다', async ({ page }) => {
  const posts: Record<string, unknown>[] = [];
  const patches: Record<string, unknown>[] = [];
  await mockApi(page, {
    ...loggedIn,
    'POST /product-categories': (route: Route) => {
      const body = bodyOf(route);
      posts.push(body);
      return body.name === '복합기'
        ? route.fulfill({ status: 409, json: { message: '같은 이름의 분류가 이미 있습니다' } })
        : route.fulfill({ status: 201, json: { id: 'new' } });
    },
    'PATCH /product-categories/cat-color': (route: Route) => {
      patches.push(bodyOf(route));
      return route.fulfill({ json: {} });
    },
  });

  await page.goto('/products/categories');
  const colorRow = page.getByRole('row', { name: /컬러/ });
  await expect(colorRow).toContainText('사용');

  await page.getByRole('button', { name: '+ 대분류' }).click();
  await page.getByLabel('분류 이름').fill('복합기');
  await page.getByRole('button', { name: '저장' }).click();
  await expect(page.getByLabel('분류 이름')).toHaveAccessibleDescription('같은 이름의 분류가 이미 있습니다');
  await page.getByLabel('분류 이름').fill('프린터');
  await page.getByRole('button', { name: '저장' }).click();
  await expect(page.getByLabel('분류 이름')).toBeHidden();

  await page
    .getByRole('row', { name: /복합기/ })
    .getByRole('button', { name: '+ 중분류' })
    .click();
  await page.getByLabel('분류 이름').fill('흑백');
  await page.getByLabel('순서').fill('2');
  await page.getByRole('button', { name: '저장' }).click();
  await expect(page.getByLabel('분류 이름')).toBeHidden();

  await colorRow.getByRole('button', { name: '사용 중지' }).click();
  await expect.poll(() => patches).toEqual([{ isActive: false }]);
  expect(posts).toEqual([
    { name: '복합기', sortOrder: 0 },
    { name: '프린터', sortOrder: 0 },
    { name: '흑백', sortOrder: 2, parentId: 'cat-mfp' },
  ]);
});

test('직원은 분류를 만들 수 있지만 고치거나 사용 중지할 수 없다', async ({ page }) => {
  await mockApi(page, { ...loggedIn, ...staff });

  await page.goto('/products/categories');
  await expect(page.getByRole('row', { name: /컬러/ })).toBeVisible();
  await expect(page.getByRole('button', { name: '+ 대분류' })).toBeVisible();
  await expect(page.getByRole('button', { name: '+ 중분류' }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: '수정' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '사용 중지' })).toHaveCount(0);
});
