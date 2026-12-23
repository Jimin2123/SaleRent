import { expect, test, type Route } from '@playwright/test';

import { ACCESS_TOKEN, json, ME, mockApi } from './mockApi.ts';

const PRODUCT = { id: 'product-1', name: '컬러 복합기', spec: 'A3' };

const ASSET = {
  id: 'asset-1',
  assetNo: 'AS-00001',
  serialNo: 'SN-001',
  status: 'AVAILABLE',
  purchasedAt: '2025-03-02T00:00:00.000Z',
  purchasePrice: 2500000,
  purchasedFromPartnerId: 'partner-1',
  memo: null,
  createdAt: '2026-12-21T01:00:00.000Z',
  productId: 'product-1',
  product: PRODUCT,
  purchasedFromPartner: { id: 'partner-1', name: '한빛사무기' },
};

function history(id: string, fromStatus: string | null, toStatus: string, extra: Record<string, unknown> = {}) {
  return {
    id,
    fromStatus,
    toStatus,
    reason: null,
    sourceType: 'MANUAL',
    revertsId: null,
    revertedBy: null as { id: string } | null,
    createdAt: '2026-12-21T01:00:00.000Z',
    actorMember: { id: 'member-1', user: { name: '홍길동' } },
    ...extra,
  };
}

const listOf = (items: unknown[], total = items.length) => json({ items, total, page: 1, size: 20 });

const loggedIn = {
  'POST /auth/refresh': json({ accessToken: ACCESS_TOKEN }),
  'GET /products': listOf([PRODUCT]),
  'GET /partners': listOf([{ id: 'partner-1', name: '한빛사무기' }]),
  'GET /rental-contracts': listOf([]),
  'GET /service-requests': listOf([]),
};

const staff = { 'GET /auth/me': json({ ...ME, memberships: [{ ...ME.memberships[0], role: 'STAFF' }] }) };

const bodyOf = (route: Route) => route.request().postDataJSON() as Record<string, unknown>;

test('목록에 자산이 보이고 검색·필터 조건으로 다시 부른다', async ({ page }) => {
  const queries: URLSearchParams[] = [];
  await mockApi(page, {
    ...loggedIn,
    'GET /assets': (route: Route) => {
      queries.push(new URL(route.request().url()).searchParams);
      return listOf([ASSET])(route);
    },
  });

  await page.goto('/');
  await page.getByRole('link', { name: '자산' }).click();
  const row = page.getByRole('row', { name: /AS-00001/ });
  await expect(row).toContainText('컬러 복합기');
  await expect(row).toContainText('SN-001');
  await expect(row).toContainText('2025-03-02');
  await expect(row).toContainText('한빛사무기');
  await expect(row).toContainText('대기');

  await page.getByLabel('품목').selectOption('product-1');
  await expect.poll(() => queries.at(-1)?.get('productId')).toBe('product-1');
  await page.getByLabel('상태').selectOption('INSPECTING');
  await expect.poll(() => queries.at(-1)?.get('status')).toBe('INSPECTING');
  await page.getByLabel('자산 검색').fill('SN');
  await page.getByRole('main').getByRole('button', { name: '검색', exact: true }).click();
  await expect.poll(() => queries.at(-1)?.get('q')).toBe('SN');
});

test('품목만 골라 등록하면 상세로 간다', async ({ page }) => {
  let body: Record<string, unknown> | undefined;
  await mockApi(page, {
    ...loggedIn,
    'GET /assets': listOf([]),
    'POST /assets': (route: Route) => {
      body = bodyOf(route);
      return route.fulfill({ status: 201, json: ASSET });
    },
    'GET /assets/asset-1': json(ASSET),
    'GET /assets/asset-1/histories': json([history('h1', null, 'AVAILABLE', { reason: '최초 등록' })]),
  });

  await page.goto('/assets');
  await page.getByRole('link', { name: '자산 등록' }).click();
  await page.getByRole('button', { name: '등록', exact: true }).click();
  await expect(page.getByText('품목을 고르세요')).toBeVisible();

  await page.getByLabel(/^품목/).selectOption('product-1');
  await page.getByText('점검중', { exact: true }).click();
  await page.getByLabel('매입일').fill('2025-03-02');
  await page.getByLabel('매입가 (원, 부가세 별도)').fill('2500000');
  await expect(page.getByLabel('매입가 (원, 부가세 별도)')).toHaveValue('2,500,000');
  await page.getByLabel('매입처').selectOption('partner-1');
  await page.getByRole('button', { name: '등록', exact: true }).click();

  await expect(page).toHaveURL('/assets/asset-1');
  expect(body).toEqual({
    productId: 'product-1',
    status: 'INSPECTING',
    purchasedAt: '2025-03-02',
    purchasePrice: 2500000,
    purchasedFromPartnerId: 'partner-1',
  });
});

test('시리얼이 겹치면 시리얼 칸에 알린다', async ({ page }) => {
  await mockApi(page, {
    ...loggedIn,
    'POST /assets': json({ message: '같은 품목에 같은 시리얼의 자산이 이미 있습니다' }, 409),
  });

  await page.goto('/assets/new?product=product-1');
  await expect(page.getByLabel(/^품목/)).toHaveValue('product-1');
  await page.getByLabel('시리얼').fill('SN-001');
  await page.getByRole('button', { name: '등록', exact: true }).click();
  await expect(page.getByLabel('시리얼')).toHaveAccessibleDescription('같은 품목에 같은 시리얼의 자산이 이미 있습니다');
});

test('수정하면 비운 칸은 null로 보내고 상세로 돌아간다', async ({ page }) => {
  let body: Record<string, unknown> | undefined;
  await mockApi(page, {
    ...loggedIn,
    'GET /assets/asset-1': json(ASSET),
    'GET /assets/asset-1/histories': json([]),
    'PATCH /assets/asset-1': (route: Route) => {
      body = bodyOf(route);
      return route.fulfill({ json: ASSET });
    },
  });

  await page.goto('/assets/asset-1/edit');
  await expect(page.getByLabel('품목')).toHaveValue('컬러 복합기 (A3)');
  await expect(page.getByLabel('매입일')).toHaveValue('2025-03-02');
  await page.getByLabel('시리얼').fill('');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page).toHaveURL('/assets/asset-1');
  expect(body).toEqual({
    assetNo: 'AS-00001',
    serialNo: null,
    purchasedAt: '2025-03-02',
    purchasePrice: 2500000,
    purchasedFromPartnerId: 'partner-1',
    memo: null,
  });
});

test('상세에서 사유를 넣어 점검을 시작하고, 마지막 변경을 정정한다', async ({ page }) => {
  let status = 'AVAILABLE';
  let histories = [history('h1', null, 'AVAILABLE', { reason: '최초 등록' })];
  const posts: [string, Record<string, unknown>][] = [];
  await mockApi(page, {
    ...loggedIn,
    'GET /assets/asset-1': (route: Route) => route.fulfill({ json: { ...ASSET, status } }),
    'GET /assets/asset-1/histories': (route: Route) => route.fulfill({ json: histories }),
    'POST /assets/asset-1/status': (route: Route) => {
      posts.push(['status', bodyOf(route)]);
      status = 'INSPECTING';
      histories = [history('h2', 'AVAILABLE', 'INSPECTING', { reason: '토너 누수' }), ...histories];
      return route.fulfill({ status: 201, json: { ...ASSET, status } });
    },
    'POST /assets/asset-1/histories/h2/revert': (route: Route) => {
      posts.push(['revert', bodyOf(route)]);
      status = 'AVAILABLE';
      histories = [
        history('h3', 'INSPECTING', 'AVAILABLE', { revertsId: 'h2' }),
        { ...histories[0], revertedBy: { id: 'h3' } },
        ...histories.slice(1),
      ];
      return route.fulfill({ status: 201, json: { ...ASSET, status } });
    },
  });

  await page.goto('/assets/asset-1');
  await expect(page.getByRole('row', { name: /등록 → 대기/ })).toContainText('최초 등록');
  // 최초 등록은 정정할 수 없다
  await expect(page.getByRole('button', { name: '정정' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '점검 완료' })).toHaveCount(0);

  await page.getByRole('button', { name: '점검 시작' }).click();
  await page.getByLabel('사유').fill('토너 누수');
  // 머리글 버튼 다음, 사유 입력 줄의 확인 버튼
  await page.getByRole('button', { name: '점검 시작' }).last().click();
  await expect(page.getByRole('row', { name: /대기 → 점검중/ })).toContainText('토너 누수');
  await expect(page.getByRole('button', { name: '점검 완료' })).toBeVisible();

  await page
    .getByRole('row', { name: /대기 → 점검중/ })
    .getByRole('button', { name: '정정' })
    .click();
  // 사유 입력 줄은 이력 표 위에 열린다
  await page.getByRole('button', { name: '정정', exact: true }).first().click();
  await expect(page.getByRole('row', { name: /점검중 → 대기/ })).toContainText('정정');
  await expect(page.getByRole('row', { name: /대기 → 점검중/ })).toContainText('(정정됨)');
  // 정정한 줄과 정정된 줄은 다시 정정할 수 없다
  await expect(page.getByRole('button', { name: '정정' })).toHaveCount(0);
  expect(posts).toEqual([
    ['status', { status: 'INSPECTING', reason: '토너 누수' }],
    ['revert', {}],
  ]);
});

test('직원에게는 폐기·정정 버튼이 보이지 않는다', async ({ page }) => {
  await mockApi(page, {
    ...loggedIn,
    ...staff,
    'GET /assets/asset-1': json(ASSET),
    'GET /assets/asset-1/histories': json([
      history('h2', 'INSPECTING', 'AVAILABLE'),
      history('h1', null, 'INSPECTING'),
    ]),
  });

  await page.goto('/assets/asset-1');
  await expect(page.getByRole('button', { name: '점검 시작' })).toBeVisible();
  await expect(page.getByRole('button', { name: '폐기' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '정정' })).toHaveCount(0);
});

test('폐기한 자산에는 상태 변경 버튼이 없다', async ({ page }) => {
  await mockApi(page, {
    ...loggedIn,
    'GET /assets/asset-1': json({ ...ASSET, status: 'DISPOSED' }),
    'GET /assets/asset-1/histories': json([history('h2', 'AVAILABLE', 'DISPOSED'), history('h1', null, 'AVAILABLE')]),
  });

  await page.goto('/assets/asset-1');
  await expect(page.getByRole('main')).toContainText('폐기');
  for (const name of ['점검 시작', '점검 완료', '폐기']) {
    await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0);
  }
  // 폐기 취소는 정정으로
  await expect(page.getByRole('button', { name: '정정' })).toBeVisible();
});

const CONTRACT = {
  id: 'contract-1',
  contractNo: 'RC-000001',
  status: 'ACTIVE',
  startDate: '2026-01-01T00:00:00.000Z',
  endDate: '2999-12-31T00:00:00.000Z',
  partner: { id: 'partner-1', name: '서윤치과' },
  itemCount: 1,
  monthlyFeeTotal: 80000,
};

test('자산 상세에서 그 장비의 계약을 본다', async ({ page }) => {
  let query: URLSearchParams | undefined;
  await mockApi(page, {
    ...loggedIn,
    'GET /assets/asset-1': json(ASSET),
    'GET /assets/asset-1/histories': json([]),
    'GET /rental-contracts': (route: Route) => {
      query = new URL(route.request().url()).searchParams;
      return json({ items: [CONTRACT], total: 1, page: 1, size: 10 })(route);
    },
  });
  await page.goto('/assets/asset-1');
  await expect(page.getByRole('row', { name: /RC-000001/ })).toContainText('80,000원');
  await expect(page.getByRole('link', { name: 'RC-000001' })).toHaveAttribute('href', '/rental-contracts/contract-1');
  expect(query?.get('assetId')).toBe('asset-1');
});
