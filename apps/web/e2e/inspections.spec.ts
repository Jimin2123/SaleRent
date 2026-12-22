import { expect, test, type Page, type Route } from '@playwright/test';

import { ACCESS_TOKEN, json, mockApi, type ApiHandlers } from './mockApi.ts';

const MANAGER = { id: 'member-1', user: { name: '이직원' } };
const DUE = {
  id: 'contract-1',
  contractNo: 'RC-000001',
  inspectionMonths: 3,
  partner: { id: 'partner-1', name: '서윤치과', managerMember: MANAGER },
  itemCount: 2,
  lastInspectedOn: '2026-09-21T00:00:00.000Z',
  nextInspectionOn: '2026-12-21T00:00:00.000Z',
};
const TODAY_DUE = {
  ...DUE,
  id: 'contract-2',
  contractNo: 'RC-000002',
  partner: { id: 'partner-2', name: '동해물산', managerMember: null },
  itemCount: 1,
  lastInspectedOn: null,
  nextInspectionOn: '2026-12-22T00:00:00.000Z',
};
const LATER_DUE = {
  ...DUE,
  id: 'contract-3',
  contractNo: 'RC-000003',
  partner: { id: 'partner-3', name: '가나학원', managerMember: null },
  nextInspectionOn: '2026-12-23T00:00:00.000Z',
};

const listOf = (items: unknown[], total = items.length) => json({ items, total, page: 1, size: 20 });
const bodyOf = (route: Route) => route.request().postDataJSON() as Record<string, unknown>;

// 오늘을 2026-12-22로 맞추고 연다
async function open(page: Page, path: string, handlers: ApiHandlers = {}) {
  await page.clock.setFixedTime(new Date('2026-12-22T03:00:00Z'));
  await mockApi(page, {
    'POST /auth/refresh': json({ accessToken: ACCESS_TOKEN }),
    'GET /members': json([{ id: 'member-1', name: '이직원', role: 'STAFF', status: 'ACTIVE' }]),
    'GET /inspections/due': listOf([DUE, TODAY_DUE, LATER_DUE]),
    ...handlers,
  });
  await page.goto(path);
}

test('갈 곳을 날짜 순으로 보고 담당 직원과 거래처로 찾는다', async ({ page }) => {
  const queries: URLSearchParams[] = [];
  await open(page, '/', {
    'GET /inspections/due': (route: Route) => {
      queries.push(new URL(route.request().url()).searchParams);
      return listOf([DUE, TODAY_DUE, LATER_DUE])(route);
    },
  });
  await page.getByRole('link', { name: '정기점검' }).click();
  const row = page.getByRole('row', { name: /서윤치과/ });
  for (const text of ['2026-12-21', '지남', 'RC-000001', '2대', '이직원', '3개월마다', '2026-09-21']) {
    await expect(row).toContainText(text);
  }
  for (const text of ['오늘', '미정', '없음']) {
    await expect(page.getByRole('row', { name: /동해물산/ })).toContainText(text);
  }
  await expect(page.getByRole('row', { name: /가나학원/ })).not.toContainText(/오늘|지남/);
  await expect(row.getByRole('link', { name: 'RC-000001' })).toHaveAttribute('href', '/rental-contracts/contract-1');

  await page.getByRole('combobox', { name: '담당 직원' }).selectOption('이직원');
  await expect.poll(() => queries.at(-1)?.get('managerMemberId')).toBe('member-1');
  await page.getByRole('textbox', { name: '정기점검 검색' }).fill('서윤');
  await page.getByRole('search').getByRole('button', { name: '검색' }).click();
  await expect.poll(() => queries.at(-1)?.get('q')).toBe('서윤');
  expect(queries.at(-1)?.get('managerMemberId')).toBe('member-1');
});

test('목록에서 점검을 기록하면 다음 점검일이 바뀌고, 고장이면 AS로 이어 간다', async ({ page }) => {
  let items: unknown[] = [DUE, TODAY_DUE];
  let body: Record<string, unknown> | undefined;
  await open(page, '/inspections', {
    'GET /inspections/due': (route: Route) => listOf(items)(route),
    'POST /inspections': (route: Route) => {
      body = bodyOf(route);
      items = [
        TODAY_DUE,
        { ...DUE, lastInspectedOn: '2026-12-22T00:00:00.000Z', nextInspectionOn: '2027-03-22T00:00:00.000Z' },
      ];
      return json({}, 201)(route);
    },
  });
  const row = page.getByRole('row', { name: /RC-000001/ });
  await expect(row.getByRole('link', { name: 'AS 접수' })).toHaveAttribute(
    'href',
    '/service-requests/new?partnerId=partner-1',
  );
  await row.getByRole('button', { name: '점검 기록' }).click();
  const form = page.getByRole('form', { name: '점검 기록' });
  await form.getByLabel('점검한 날').fill('2026-12-23');
  await form.getByRole('button', { name: '기록 추가' }).click();
  await expect(form.getByLabel('점검한 날')).toHaveAccessibleDescription('오늘까지만 적을 수 있어요');
  await expect(form.getByLabel('한 일')).toHaveAccessibleDescription('한 일을 입력하세요');
  await form.getByLabel('점검한 날').fill('2026-12-22');
  await form.getByLabel('한 일').fill('롤러 청소');
  await form.getByRole('button', { name: '기록 추가' }).click();

  await expect(form).toHaveCount(0);
  await expect(row).toContainText('2027-03-22');
  expect(body).toEqual({ contractId: 'contract-1', inspectedOn: '2026-12-22', work: '롤러 청소' });
  const done = page.getByRole('status');
  await expect(done).toContainText('서윤치과 점검을 기록했어요');
  await expect(done.getByRole('link', { name: 'AS를 접수' })).toHaveAttribute(
    'href',
    '/service-requests/new?partnerId=partner-1',
  );
});

test('기록하지 못하면 이유를 보여 주고 입력한 값이 남는다', async ({ page }) => {
  await open(page, '/inspections', {
    'POST /inspections': json({ message: '그날 이 계약으로 나가 있던 장비가 없습니다' }, 400),
  });
  await page
    .getByRole('row', { name: /RC-000001/ })
    .getByRole('button', { name: '점검 기록' })
    .click();
  const form = page.getByRole('form', { name: '점검 기록' });
  await form.getByLabel('한 일').fill('롤러 청소');
  await form.getByRole('button', { name: '기록 추가' }).click();
  await expect(form.getByRole('alert')).toHaveText('저장하지 못했습니다. 점검한 날에 장비가 나가 있었는지 확인하세요');
  await expect(form.getByLabel('한 일')).toHaveValue('롤러 청소');
});

test('점검할 곳이 없으면 주기를 정하라고 알려 준다', async ({ page }) => {
  await open(page, '/inspections', { 'GET /inspections/due': listOf([]) });
  await expect(page.getByText('점검할 곳이 없습니다. 계약에서 점검 주기를 정하면 여기에 보여요')).toBeVisible();
});
