import { expect, test, type Page, type Route } from '@playwright/test';

import { ACCESS_TOKEN, json, mockApi, type ApiHandlers } from './mockApi.ts';

const RECEIVABLE = {
  partner: { id: 'partner-1', name: '서윤치과' },
  invoiceCount: 2,
  oldestDueDate: '2026-12-10T00:00:00.000Z',
  unpaidAmount: 200000,
  overdueAmount: 100000,
  unusedAmount: 0,
};
const RECEIVABLES = {
  items: [
    RECEIVABLE,
    {
      ...RECEIVABLE,
      partner: { id: 'partner-2', name: '한빛상사' },
      invoiceCount: 1,
      oldestDueDate: '2027-01-10T00:00:00.000Z',
      unpaidAmount: 50000,
      overdueAmount: 0,
      unusedAmount: 20000,
    },
  ],
  total: 2,
  page: 1,
  size: 50,
  unpaidAmount: 250000,
  overdueAmount: 100000,
};

// 2026년 12월 22일에 화면을 연다
async function open(page: Page, path: string, handlers: ApiHandlers = {}) {
  await page.clock.setFixedTime('2026-12-22T03:00:00Z');
  await mockApi(page, {
    'POST /auth/refresh': json({ accessToken: ACCESS_TOKEN }),
    'GET /receivables': json(RECEIVABLES),
    ...handlers,
  });
  await page.goto(path);
}

test('거래처별 미수를 보고, 기한 지난 거래처와 이름으로 찾는다', async ({ page }) => {
  const queries: URLSearchParams[] = [];
  await open(page, '/', {
    'GET /receivables': (route: Route) => {
      queries.push(new URL(route.request().url()).searchParams);
      return json(RECEIVABLES)(route);
    },
  });
  await page.getByRole('link', { name: '수납', exact: true }).click();
  await expect(page.getByText('받을 돈 250,000원 · 기한 지남 100,000원')).toBeVisible();
  await expect(page.getByRole('row', { name: /서윤치과/ })).toContainText('2건2026-12-10100,000원200,000원—');
  await expect(page.getByRole('row', { name: /한빛상사/ })).toContainText('1건2027-01-10—50,000원20,000원');

  await page.getByLabel('결제 기한').selectOption('기한 지난 거래처');
  await expect.poll(() => queries.at(-1)?.get('status')).toBe('OVERDUE');
  await page.getByLabel('미수 검색').fill('서윤');
  await page.getByRole('main').getByRole('button', { name: '검색', exact: true }).click();
  await expect.poll(() => queries.at(-1)?.get('q')).toBe('서윤');
  await expect(page).toHaveURL(/status=OVERDUE&q=/);
});
