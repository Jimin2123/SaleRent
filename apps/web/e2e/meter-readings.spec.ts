import { expect, test, type Page, type Route } from '@playwright/test';

import { ACCESS_TOKEN, json, mockApi, type ApiHandlers } from './mockApi.ts';

const NONE = { readOn: null, mono: null, color: null };
const LINE_1 = {
  itemId: 'item-1',
  contract: { id: 'contract-1', contractNo: 'RC-000001' },
  partner: { id: 'partner-1', name: '서윤치과' },
  site: { id: 'site-1', name: '접수처' },
  asset: { id: 'asset-1', assetNo: 'AS-00001', serialNo: 'SN-1', product: { id: 'product-1', name: '컬러 복합기' } },
  hasMono: true,
  hasColor: true,
  previous: { readOn: '2026-10-31T00:00:00.000Z', mono: 3600, color: 520 },
  next: NONE,
  reading: null,
};
const LINE_2 = {
  ...LINE_1,
  itemId: 'item-2',
  asset: { ...LINE_1.asset, id: 'asset-2', assetNo: 'AS-00002' },
  hasColor: false,
  previous: { readOn: '2026-10-05T00:00:00.000Z', mono: 100, color: null },
  next: { readOn: '2026-12-10T00:00:00.000Z', mono: 1000, color: null },
  reading: { id: 'reading-2', readOn: '2026-11-30T00:00:00.000Z', mono: 900, color: null },
};

const listOf = (items: unknown[], total = items.length) =>
  json({ items, total, page: 1, size: 50, targetCount: 2, readCount: 1 });

// 2026년 12월 22일의 11월 검침 화면을 연다
async function open(page: Page, handlers: ApiHandlers = {}, query = '?month=2026-11') {
  await page.clock.setFixedTime('2026-12-22T03:00:00Z');
  const calls = await mockApi(page, {
    'POST /auth/refresh': json({ accessToken: ACCESS_TOKEN }),
    'GET /meter-readings': listOf([LINE_1, LINE_2]),
    ...handlers,
  });
  await page.goto(`/meter-readings${query}`);
  return calls;
}

const saveButton = (page: Page) => page.getByRole('button', { name: /저장$/ });

test('메뉴로 들어가면 이번 달이 열리고, 달·검침 여부·검색 조건으로 다시 부른다', async ({ page }) => {
  const queries: URLSearchParams[] = [];
  await open(
    page,
    {
      'GET /meter-readings': (route: Route) => {
        queries.push(new URL(route.request().url()).searchParams);
        return listOf([LINE_1, LINE_2])(route);
      },
    },
    '',
  );
  await expect(page.getByRole('link', { name: '검침', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: '2026년 12월' })).toBeVisible();
  await expect(page.getByText('2대 중 1대 검침')).toBeVisible();
  await expect(page.getByLabel('검침일')).toHaveValue('2026-12-22');
  await expect(page.getByRole('button', { name: '다음 달' })).toBeDisabled();
  expect(queries.at(-1)?.get('month')).toBe('2026-12');

  await page.getByRole('button', { name: '이전 달' }).click();
  await expect(page.getByRole('heading', { name: '2026년 11월' })).toBeVisible();
  await expect(page.getByLabel('검침일')).toHaveValue('2026-11-30');
  await page.getByLabel('검침 여부').selectOption('UNREAD');
  await page.getByLabel('검침 검색').fill('서윤');
  await page.getByRole('main').getByRole('button', { name: '검색', exact: true }).click();
  await expect.poll(() => queries.at(-1)?.toString()).toContain('month=2026-11&status=UNREAD&q=');
});

test('카운터를 넣으면 사용 매수가 보이고, 고친 장비만 한 번에 저장한다', async ({ page }) => {
  let body: unknown;
  let saved = false;
  await open(page, {
    'GET /meter-readings': (route: Route) =>
      listOf([
        saved
          ? { ...LINE_1, reading: { id: 'reading-1', readOn: '2026-11-29T00:00:00.000Z', mono: 7100, color: 600 } }
          : LINE_1,
        LINE_2,
      ])(route),
    'POST /meter-readings': (route: Route) => {
      body = route.request().postDataJSON();
      saved = true;
      return route.fulfill({ status: 204 });
    },
  });
  await expect(page.getByLabel('AS-00002 흑백 카운터')).toHaveValue('900');
  await expect(page.getByLabel('AS-00002 컬러 카운터')).toHaveCount(0);
  await expect(page.getByText('800장')).toBeVisible();
  await expect(saveButton(page)).toBeDisabled();

  await page.getByLabel('AS-00001 흑백 카운터').fill('7,100');
  await expect(page.getByText('3,500장')).toBeVisible();
  await page.getByLabel('AS-00001 컬러 카운터').fill('600');
  await page.getByLabel('검침일').fill('2026-11-29');
  await page.getByRole('button', { name: '1대 저장' }).click();
  await expect(page.getByRole('status')).toHaveText('1대를 저장했어요');
  expect(body).toEqual({
    month: '2026-11',
    readOn: '2026-11-29',
    items: [{ itemId: 'item-1', mono: 7100, color: 600 }],
  });
  await expect(page.getByRole('button', { name: 'AS-00001 검침 지우기' })).toBeVisible();
  await expect(saveButton(page)).toBeDisabled();
});

test('잘못 넣은 칸과 검침일에 이유가 보이고 저장하지 않는다', async ({ page }) => {
  const calls = await open(page);
  const cell = (label: string) => page.getByRole('cell').filter({ has: page.getByLabel(label) });
  await page.getByLabel('AS-00001 흑백 카운터').fill('3599');
  await page.getByLabel('AS-00002 흑백 카운터').fill('1001');
  await saveButton(page).click();
  await expect(cell('AS-00001 흑백 카운터')).toContainText('지난 카운터(3,600)보다 작을 수 없어요');
  await expect(cell('AS-00001 컬러 카운터')).toContainText('카운터를 입력하세요');
  await expect(cell('AS-00002 흑백 카운터')).toContainText('다음 카운터(1,000)보다 클 수 없어요');

  await page.getByLabel('AS-00001 흑백 카운터').fill('3.5');
  for (const [date, message] of [
    ['2026-10-31', '그 달 1일보다 빠를 수 없어요'],
    ['2026-12-23', '앞으로의 날짜는 넣을 수 없어요'],
    ['2026-12-11', 'AS-00002의 다음 검침일이나 반납일(2026-12-10)보다 늦을 수 없어요'],
  ]) {
    await page.getByLabel('검침일').fill(date);
    await saveButton(page).click();
    await expect(page.getByText(message)).toBeVisible();
  }
  await expect(cell('AS-00001 흑백 카운터')).toContainText('0 이상 정수로 입력하세요');
  expect(calls).not.toContain('POST /meter-readings');
});

test('검침을 지우면 목록을 다시 부르고, 서버가 거절하면 알려 준다', async ({ page }) => {
  let deleted = false;
  await open(page, {
    'GET /meter-readings': (route: Route) => listOf([LINE_1, deleted ? { ...LINE_2, reading: null } : LINE_2])(route),
    'DELETE /meter-readings/reading-2': (route: Route) => {
      deleted = true;
      return route.fulfill({ status: 204 });
    },
    'POST /meter-readings': json({ message: 'AS-00001: 카운터가 지난 카운터보다 작습니다' }, 400),
  });
  page.on('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'AS-00002 검침 지우기' }).click();
  await expect(page.getByRole('status')).toHaveText('AS-00002의 검침을 지웠어요');
  await expect(page.getByLabel('AS-00002 흑백 카운터')).toHaveValue('');

  await page.getByLabel('AS-00002 흑백 카운터').fill('950');
  await saveButton(page).click();
  await expect(page.getByRole('alert')).toContainText('카운터가 지난 카운터보다 작습니다');
  await expect(page.getByLabel('AS-00002 흑백 카운터')).toHaveValue('950');
});

test('저장하지 않은 값이 있으면 옮기기 전에 물어본다', async ({ page }) => {
  await open(page);
  const input = page.getByLabel('AS-00002 흑백 카운터');
  await input.fill('950');
  const messages: string[] = [];
  let accept = false;
  page.on('dialog', (dialog) => {
    messages.push(dialog.message());
    return accept ? dialog.accept() : dialog.dismiss();
  });

  await page.getByRole('button', { name: '이전 달' }).click();
  await expect.poll(() => messages.length).toBe(1);
  await expect(page.getByRole('heading', { name: '2026년 11월' })).toBeVisible();
  await expect(input).toHaveValue('950');

  accept = true;
  await page.getByRole('button', { name: '이전 달' }).click();
  await expect(page.getByRole('heading', { name: '2026년 10월' })).toBeVisible();
  await expect(input).toHaveValue('900');
  expect(messages).toHaveLength(2);
});

test('검침 전 장비만 보다가 마지막 페이지를 모두 저장하면 처음 페이지로 간다', async ({ page }) => {
  let saved = false;
  await open(
    page,
    {
      'GET /meter-readings': (route: Route) => {
        const isLast = new URL(route.request().url()).searchParams.get('page') === '2';
        if (isLast) return listOf(saved ? [] : [{ ...LINE_2, reading: null }], saved ? 50 : 51)(route);
        return listOf([LINE_1], 50)(route);
      },
      'POST /meter-readings': (route: Route) => {
        saved = true;
        return route.fulfill({ status: 204 });
      },
    },
    '?month=2026-11&status=UNREAD&page=2',
  );
  await page.getByLabel('AS-00002 흑백 카운터').fill('950');
  await saveButton(page).click();
  await expect(page.getByLabel('AS-00001 흑백 카운터')).toBeVisible();
  await expect(page).not.toHaveURL(/page=/);
});
