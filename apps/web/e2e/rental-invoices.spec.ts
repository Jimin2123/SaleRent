import { expect, test, type Page, type Route } from '@playwright/test';

import { ACCESS_TOKEN, json, ME, mockApi, type ApiHandlers } from './mockApi.ts';

const HEAD = { status: 'DRAFT', confirmedAt: null, supplyAmount: 100000, vatAmount: 10000, totalAmount: 110000 };
const READY = { ...HEAD, partner: { id: 'partner-1', name: '서윤치과' }, deviceCount: 2, missingCount: 0 };
const MISSING = { ...HEAD, partner: { id: 'partner-2', name: '한빛상사' }, deviceCount: 1, missingCount: 1 };
const CONFIRMED = {
  ...HEAD,
  partner: { id: 'partner-3', name: '새봄학원' },
  status: 'CONFIRMED',
  confirmedAt: '2026-12-02T01:00:00.000Z',
  deviceCount: 1,
  missingCount: 0,
};

const listOf = (items: unknown[]) =>
  json({
    items,
    total: items.length,
    page: 1,
    size: 50,
    partnerCount: 3,
    confirmedCount: 1,
    totalAmount: 330000,
  });

// 달 중간에 교체한 컬러 장비와 검침하지 않는 장비
const DETAIL = {
  ...HEAD,
  partner: READY.partner,
  month: '2026-11',
  missing: [],
  contracts: [
    {
      id: 'contract-1',
      contractNo: 'RC-000001',
      allowanceMethod: 'PER_ASSET',
      pooled: null,
      amount: 100000,
      lines: [
        {
          itemId: 'item-2',
          assetNo: 'AS-00002',
          productName: '컬러 복합기',
          siteName: '접수처',
          monthlyFee: 90000,
          days: 15,
          baseAmount: 45000,
          mono: { included: 1500, used: 2000, excess: 500, unitFee: 10, amount: 5000 },
          color: { included: 100, used: 80, excess: 0, unitFee: 100, amount: 0 },
          segments: [
            {
              assetNo: 'AS-00001',
              from: '2026-11-16',
              to: '2026-11-20',
              mono: { start: 1000, end: 1500 },
              color: { start: 0, end: 30 },
            },
            {
              assetNo: 'AS-00002',
              from: '2026-11-20',
              to: '2026-11-30',
              mono: { start: 0, end: 1500 },
              color: { start: 10, end: 60 },
            },
          ],
        },
        {
          itemId: 'item-3',
          assetNo: 'AS-00003',
          productName: '정수기',
          siteName: null,
          monthlyFee: 50000,
          days: 30,
          baseAmount: 50000,
          mono: null,
          color: null,
          segments: [{ assetNo: 'AS-00003', from: '2026-11-01', to: '2026-11-30', mono: null, color: null }],
        },
      ],
    },
  ],
};

const asStaff = { 'GET /auth/me': json({ ...ME, memberships: [{ ...ME.memberships[0], role: 'STAFF' }] }) };

// 2026년 12월 22일에 화면을 연다
async function open(page: Page, path: string, handlers: ApiHandlers = {}) {
  await page.clock.setFixedTime('2026-12-22T03:00:00Z');
  const calls = await mockApi(page, {
    'POST /auth/refresh': json({ accessToken: ACCESS_TOKEN }),
    'GET /rental-invoices': listOf([READY, MISSING, CONFIRMED]),
    'GET /rental-invoices/partner-1': json(DETAIL),
    ...handlers,
  });
  await page.goto(path);
  return calls;
}

test('이번 달이 열리고, 달·상태·검색 조건으로 다시 부른다', async ({ page }) => {
  const queries: URLSearchParams[] = [];
  await open(page, '/rental-invoices', {
    'GET /rental-invoices': (route: Route) => {
      queries.push(new URL(route.request().url()).searchParams);
      return listOf([READY, MISSING, CONFIRMED])(route);
    },
  });
  await expect(page.getByRole('link', { name: '청구서', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: '2026년 12월' })).toBeVisible();
  await expect(page.getByText('3곳 중 1곳 확정 · 합계 330,000원')).toBeVisible();
  await expect(page.getByRole('row', { name: /한빛상사/ })).toContainText('검침 빠짐 1대');
  expect(queries.at(-1)?.get('month')).toBe('2026-12');

  await page.getByRole('button', { name: '이전 달' }).click();
  await expect(page.getByRole('heading', { name: '2026년 11월' })).toBeVisible();
  await page.getByLabel('상태').selectOption('DRAFT');
  await expect(page).toHaveURL(/status=DRAFT/);
  await page.getByLabel('청구서 검색').fill('서윤');
  await page.getByRole('main').getByRole('button', { name: '검색', exact: true }).click();
  await expect.poll(() => queries.at(-1)?.get('q')).toBe('서윤');
  expect(queries.at(-1)?.get('month')).toBe('2026-11');
  expect(queries.at(-1)?.get('status')).toBe('DRAFT');
});

test('확정할 수 있는 거래처만 골라 한 번에 확정하고, 거절되면 이유가 보인다', async ({ page }) => {
  let body: unknown;
  let done = false;
  let reject = true;
  await open(page, '/rental-invoices?month=2026-11', {
    'GET /rental-invoices': (route: Route) =>
      listOf([done ? { ...READY, status: 'CONFIRMED' } : READY, MISSING, CONFIRMED])(route),
    'POST /rental-invoices/confirm': (route: Route) => {
      body = route.request().postDataJSON();
      if (reject) return json({ message: '서윤치과: 11월 검침이 빠졌습니다' }, 409)(route);
      done = true;
      return route.fulfill({ status: 204 });
    },
  });
  page.on('dialog', (dialog) => void dialog.accept());
  await expect(page.getByLabel('한빛상사 고르기')).toBeDisabled();
  await expect(page.getByLabel('새봄학원 고르기')).toBeDisabled();
  await expect(page.getByRole('button', { name: '확정', exact: true })).toBeDisabled();

  await page.getByLabel('확정할 수 있는 거래처 모두 고르기').check();
  await page.getByRole('button', { name: '1곳 확정' }).click();
  await expect(page.getByRole('alert')).toHaveText('서윤치과: 11월 검침이 빠졌습니다');
  expect(body).toEqual({ month: '2026-11', partnerIds: ['partner-1'] });
  await expect(page.getByLabel('서윤치과 고르기')).toBeChecked();

  reject = false;
  await page.getByRole('button', { name: '1곳 확정' }).click();
  await expect(page.getByRole('status')).toHaveText('1곳을 확정했어요');
  await expect(page.getByLabel('서윤치과 고르기')).toBeDisabled();
});

test('상세에서 장비별 계산 근거를 보고, 확정했다가 취소한다', async ({ page }) => {
  let confirmed = false;
  const bodies: unknown[] = [];
  await open(page, '/rental-invoices?month=2026-11', {
    'GET /rental-invoices/partner-1': (route: Route) =>
      json(confirmed ? { ...DETAIL, status: 'CONFIRMED', confirmedAt: '2026-12-02T01:00:00.000Z' } : DETAIL)(route),
    'POST /rental-invoices/confirm': (route: Route) => {
      bodies.push(route.request().postDataJSON());
      confirmed = true;
      return route.fulfill({ status: 204 });
    },
    'POST /rental-invoices/partner-1/cancel': (route: Route) => {
      bodies.push(route.request().postDataJSON());
      confirmed = false;
      return route.fulfill({ status: 204 });
    },
  });
  page.on('dialog', (dialog) => void dialog.accept());
  await page.getByRole('link', { name: '서윤치과' }).click();
  await expect(page).toHaveURL('/rental-invoices/partner-1?month=2026-11');
  await expect(page.getByText('90,000원 중 15일 치')).toBeVisible();
  await expect(page.getByText('AS-00001 11-16 ~ 11-20')).toBeVisible();
  await expect(page.getByText('1,000 → 1,500')).toBeVisible();
  await expect(page.getByRole('row', { name: /흑백/ })).toContainText('2,000장1,500장500장5,000원장당 10원');
  await expect(page.getByRole('row', { name: /AS-00003/ })).toContainText('검침하지 않는 장비');

  await page.getByRole('button', { name: '확정', exact: true }).click();
  await page.getByRole('button', { name: '확정 취소' }).click();
  await expect(page.getByRole('button', { name: '확정', exact: true })).toBeVisible();
  expect(bodies).toEqual([{ month: '2026-11', partnerIds: ['partner-1'] }, { month: '2026-11' }]);
});

test('검침이 빠졌으면 확정할 수 없고, 그 장비의 검침 화면으로 간다', async ({ page }) => {
  await open(page, '/rental-invoices/partner-1?month=2026-11', {
    'GET /rental-invoices/partner-1': json({
      ...DETAIL,
      missing: [
        { itemId: 'item-2', assetNo: 'AS-00002', month: '2026-10' },
        { itemId: 'item-2', assetNo: 'AS-00002', month: '2026-11' },
      ],
    }),
  });
  await expect(page.getByText('검침 빠짐 1대')).toBeVisible();
  await expect(page.getByRole('button', { name: '확정', exact: true })).toBeDisabled();
  await page.getByRole('link', { name: 'AS-00002 2026년 10월 검침하기' }).click();
  await expect(page).toHaveURL('/meter-readings?month=2026-10&q=AS-00002');
});

test('합산 계약은 초과 요금을 계약 합산 줄에 보여 준다', async ({ page }) => {
  const usage = { included: 4000, used: 5000, excess: 1000, unitFee: 10, amount: 10000 };
  await open(page, '/rental-invoices/partner-1?month=2026-11', {
    'GET /rental-invoices/partner-1': json({
      ...DETAIL,
      contracts: [{ ...DETAIL.contracts[0], allowanceMethod: 'POOLED', pooled: { mono: usage, color: null } }],
    }),
  });
  await expect(page.getByRole('row', { name: /계약 합산/ })).toContainText('5,000장4,000장1,000장10,000원');
  await expect(page.getByRole('row', { name: /AS-00002/ })).not.toContainText('5,000원장당');
});

test('직원에게는 확정, 확정 취소, 청구 설정이 보이지 않는다', async ({ page }) => {
  await open(page, '/rental-invoices?month=2026-11', asStaff);
  await expect(page.getByRole('row', { name: /서윤치과/ })).toBeVisible();
  await expect(page.getByRole('checkbox')).toHaveCount(0);
  await expect(page.getByRole('main').getByRole('button', { name: /확정/ })).toHaveCount(0);
  await page.getByRole('link', { name: '서윤치과' }).click();
  await expect(page.getByText('RC-000001')).toBeVisible();
  await expect(page.getByRole('main').getByRole('button', { name: /확정/ })).toHaveCount(0);
  await page.goto('/settings');
  await expect(page.getByRole('heading', { name: '설정', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: '청구 설정' })).toHaveCount(0);
});

test('회사의 달 중간 계산 방식을 바꾼다', async ({ page }) => {
  let body: unknown;
  await open(page, '/settings', {
    'GET /auth/me/accounts': json([]),
    'GET /company/billing-settings': json({ prorationMethod: 'DAILY' }),
    'PATCH /company/billing-settings': (route: Route) => {
      body = route.request().postDataJSON();
      return json(body)(route);
    },
  });
  await expect(page.getByRole('radio', { name: '날짜로 나누기' })).toBeChecked();
  await expect(page.getByText('15일 치 45,000원')).toBeVisible();
  await page.getByText('한 달 치 받기', { exact: true }).click();
  await page.getByRole('button', { name: '저장' }).click();
  await expect(page.getByText('저장했어요')).toBeVisible();
  expect(body).toEqual({ prorationMethod: 'FULL_MONTH' });
});
