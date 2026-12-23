import { expect, test, type Page, type Route } from '@playwright/test';

import { ACCESS_TOKEN, json, ME, mockApi, type ApiHandlers } from './mockApi.ts';

const listOf = (items: unknown[], total = items.length) => json({ items, total, page: 1, size: 5 });

// 달마다 다르게 답한다. 정하지 않은 달은 할 일이 없는 달
const byMonth =
  (empty: object, months: Record<string, object>) =>
  (route: Route): Promise<void> | void =>
    json(months[new URL(route.request().url()).searchParams.get('month') ?? ''] ?? empty)(route);
const readings = (months: Record<string, object>) => byMonth({ items: [], targetCount: 0, readCount: 0 }, months);
const invoices = (months: Record<string, object>) => byMonth({ items: [], partnerCount: 0, confirmedCount: 0 }, months);

const SERVICE = {
  id: 'service-1',
  symptom: '용지 걸림',
  visitDueOn: '2026-12-21T00:00:00.000Z',
  partner: { id: 'partner-1', name: '서윤치과' },
  assigneeMember: { id: 'member-1', user: { name: '이직원' } },
};
const DUE = {
  id: 'contract-1',
  itemCount: 2,
  partner: { id: 'partner-2', name: '동해물산', managerMember: null },
  nextInspectionOn: '2026-12-22T00:00:00.000Z',
};

// 오늘을 2026-12-22로 맞추고 연다. 기본은 계약이 있고 할 일은 없는 회사
async function open(page: Page, handlers: ApiHandlers = {}) {
  await page.clock.setFixedTime(new Date('2026-12-22T03:00:00Z'));
  await mockApi(page, {
    'POST /auth/refresh': json({ accessToken: ACCESS_TOKEN }),
    'GET /rental-contracts': listOf([], 3),
    'GET /meter-readings': readings({}),
    'GET /rental-invoices': invoices({}),
    'GET /receivables': json({ items: [], unpaidAmount: 0, overdueAmount: 0 }),
    'GET /service-requests': listOf([]),
    'GET /inspections/due': listOf([]),
    ...handlers,
  });
  await page.goto('/');
}

test('이번 달에 남은 일을 보고, 누르면 남은 것만 거른 목록으로 간다', async ({ page }) => {
  await open(page, {
    'GET /meter-readings': readings({ '2026-12': { items: [], total: 0, targetCount: 10, readCount: 7 } }),
    'GET /rental-invoices': invoices({ '2026-12': { items: [], partnerCount: 8, confirmedCount: 4 } }),
    'GET /receivables': json({ items: [], unpaidAmount: 450000, overdueAmount: 120000 }),
  });
  const reading = page.getByRole('link', { name: /3대 남음/ });
  await expect(reading).toContainText('10대 중 7대 검침');
  const invoice = page.getByRole('link', { name: /4곳 남음/ });
  await expect(invoice).toContainText('8곳 중 4곳 확정');
  await expect(invoice).toHaveAttribute('href', '/rental-invoices?status=DRAFT');
  const receivable = page.getByRole('link', { name: /450,000원/ });
  await expect(receivable).toContainText('120,000원은 기한이 지났어요');
  await expect(receivable).toHaveAttribute('href', '/payments?status=OVERDUE');
  await expect(page.getByText('끝내지 못한 일이 있어요')).toHaveCount(0);

  await reading.click();
  await expect(page).toHaveURL('/meter-readings?status=UNREAD');
});

test('지난달에 남은 검침과 청구서를 알려 준다', async ({ page }) => {
  await open(page, {
    'GET /meter-readings': readings({ '2026-11': { items: [], targetCount: 5, readCount: 3 } }),
    'GET /rental-invoices': invoices({ '2026-11': { items: [], partnerCount: 4, confirmedCount: 1 } }),
  });
  const notice = page.getByRole('status');
  await expect(notice).toContainText('2026년 11월에 끝내지 못한 일이 있어요');
  await expect(notice.getByRole('link', { name: '검침 2대' })).toHaveAttribute(
    'href',
    '/meter-readings?month=2026-11&status=UNREAD',
  );
  await expect(notice.getByRole('link', { name: '청구서 3곳' })).toHaveAttribute(
    'href',
    '/rental-invoices?month=2026-11&status=DRAFT',
  );
});

test('끝나지 않은 AS와 점검할 곳을 보고 상세로 간다', async ({ page }) => {
  let query: URLSearchParams | undefined;
  await open(page, {
    'GET /service-requests': (route: Route) => {
      query = new URL(route.request().url()).searchParams;
      return listOf([SERVICE, { ...SERVICE, id: 'service-2', visitDueOn: null, assigneeMember: null }])(route);
    },
    'GET /inspections/due': listOf([DUE]),
  });
  const services = page.getByRole('link', { name: /서윤치과/ });
  for (const text of ['용지 걸림', '이직원', '2026-12-21', '지남']) await expect(services.first()).toContainText(text);
  await expect(services.first()).toHaveAttribute('href', '/service-requests/service-1');
  for (const text of ['담당 미정', '날짜 미정']) await expect(services.last()).toContainText(text);
  expect(query?.get('status')).toBe('UNFINISHED');

  const due = page.getByRole('link', { name: /동해물산/ });
  for (const text of ['2대', '담당 미정', '2026-12-22', '오늘']) await expect(due).toContainText(text);
  await expect(due).toHaveAttribute('href', '/rental-contracts/contract-1');
  await expect(page.getByRole('link', { name: '정기점검 모두 보기' })).toHaveAttribute('href', '/inspections');
});

test('할 일이 없으면 없다고, 다 했으면 끝났다고 보여 준다', async ({ page }) => {
  await open(page, {
    'GET /meter-readings': readings({ '2026-12': { items: [], targetCount: 10, readCount: 10 } }),
  });
  for (const text of [
    '10대를 모두 검침했어요',
    '이번 달에 청구할 거래처가 없어요',
    '확정한 청구서의 돈을 모두 받았어요',
    '끝나지 않은 AS가 없습니다',
    '점검할 곳이 없습니다',
  ]) {
    await expect(page.getByText(text)).toBeVisible();
  }
});

test('한 곳을 불러오지 못해도 나머지는 보인다', async ({ page }) => {
  await open(page, { 'GET /receivables': json({}, 500) });
  await expect(page.getByRole('alert')).toHaveText('받을 돈을 불러오지 못했습니다');
  await expect(page.getByText('이번 달에 검침할 장비가 없어요')).toBeVisible();
});

test('계약이 하나도 없으면 등록 순서를 안내한다', async ({ page }) => {
  await open(page, { 'GET /rental-contracts': listOf([]) });
  const steps = page.getByRole('main').getByRole('listitem');
  await expect(steps).toHaveText([/거래처 등록/, /품목 등록/, /자산 등록/, /계약 등록/]);
  await steps.first().getByRole('link').click();
  await expect(page).toHaveURL('/partners/new');
});

test('회사를 바꾸면 그 회사의 할 일로 바뀐다', async ({ page }) => {
  await open(page, {
    'GET /auth/me': json({
      ...ME,
      memberships: [ME.memberships[0], { company: { id: 'company-2', name: '한빛렌탈' }, role: 'STAFF' }],
    }),
    'GET /receivables': (route: Route) => {
      const unpaidAmount = route.request().headers()['x-company-id'] === 'company-2' ? 20000 : 10000;
      return json({ items: [], unpaidAmount, overdueAmount: 0 })(route);
    },
  });
  await expect(page.getByText('10,000원')).toBeVisible();
  await page.getByRole('button', { name: new RegExp(ME.name) }).click();
  await page.getByRole('menuitemradio', { name: /한빛렌탈/ }).click();
  await expect(page.getByText('20,000원')).toBeVisible();
  await expect(page.getByText('10,000원')).toHaveCount(0);
});
