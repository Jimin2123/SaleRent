import { expect, test, type Page, type Route } from '@playwright/test';

import { ACCESS_TOKEN, json, mockApi, type ApiHandlers } from './mockApi.ts';

const PARTNER = { id: 'partner-1', name: '서윤치과' };
const PRODUCT = { id: 'product-1', name: '컬러 복합기', spec: 'A3' };
const RENTAL_ITEM = {
  id: 'item-1',
  contractId: 'contract-1',
  asset: { id: 'asset-1', assetNo: 'AS-00001', product: PRODUCT },
  site: { id: 'site-1', name: '접수처' },
};
const VISIT = {
  id: 'visit-1',
  visitedOn: '2026-12-21T00:00:00.000Z',
  work: '부품 주문',
  actorMember: { id: 'member-1', user: { name: '이직원' } },
};
const REQUEST = {
  id: 'request-1',
  symptom: '종이가 자꾸 걸려요',
  contactName: '김실장',
  contactPhone: '010-1234-5678',
  visitDueOn: '2026-12-22T00:00:00.000Z',
  status: 'OPEN',
  createdAt: '2026-12-20T03:00:00.000Z',
  closedAt: null as string | null,
  partner: PARTNER,
  assigneeMember: { id: 'member-1', user: { name: '이직원' } } as { id: string; user: { name: string } } | null,
  rentalItem: RENTAL_ITEM as typeof RENTAL_ITEM | null,
  actorMember: { id: 'member-2', user: { name: '홍길동' } },
  closedByMember: null as { id: string; user: { name: string } } | null,
  visits: [VISIT],
};
const DONE = {
  ...REQUEST,
  status: 'DONE',
  closedAt: '2026-12-22T02:00:00.000Z',
  closedByMember: { id: 'member-1', user: { name: '이직원' } },
};
const member = (id: string, name: string, status = 'ACTIVE') => ({ id, name, status, role: 'STAFF' });

const listOf = (items: unknown[]) => json({ items, total: items.length, page: 1, size: 20 });
const bodyOf = (route: Route) => route.request().postDataJSON() as Record<string, unknown>;

// 2026년 12월 22일에 화면을 연다
async function open(page: Page, path: string, handlers: ApiHandlers = {}) {
  await page.clock.setFixedTime('2026-12-22T03:00:00Z');
  const calls = await mockApi(page, {
    'POST /auth/refresh': json({ accessToken: ACCESS_TOKEN }),
    'GET /members': json([member('member-1', '이직원'), member('member-3', '박정지', 'SUSPENDED')]),
    'GET /partners': listOf([PARTNER]),
    'GET /partners/partner-1': json({ ...PARTNER, contacts: [], sites: [] }),
    'GET /service-requests/request-1': json(REQUEST),
    ...handlers,
  });
  await page.goto(path);
  return calls;
}

test('진행 중인 AS가 먼저 보이고 상태, 담당, 검색어로 찾는다', async ({ page }) => {
  const queries: URLSearchParams[] = [];
  await open(page, '/', {
    'GET /service-requests': (route: Route) => {
      queries.push(new URL(route.request().url()).searchParams);
      return listOf([
        { ...REQUEST, id: 'request-2', symptom: '줄이 생겨요', visitDueOn: '2026-12-21T00:00:00.000Z' },
        REQUEST,
        {
          ...REQUEST,
          id: 'request-3',
          symptom: '연결 안 됨',
          visitDueOn: null,
          assigneeMember: null,
          rentalItem: null,
        },
        { ...DONE, id: 'request-4', symptom: '소음', visitDueOn: '2026-12-01T00:00:00.000Z' },
      ])(route);
    },
  });
  await page.getByRole('link', { name: 'AS', exact: true }).click();
  await expect(page.getByRole('row', { name: /줄이 생겨요/ })).toContainText('지남');
  await expect(page.getByRole('row', { name: /종이가 자꾸/ })).toContainText('오늘');
  await expect(page.getByRole('row', { name: /연결 안 됨/ })).toContainText('미정');
  // 끝난 접수는 예정일이 지났어도 표시하지 않는다
  await expect(page.getByRole('row', { name: /소음/ })).not.toContainText('지남');
  expect(queries.at(-1)?.get('status')).toBe('OPEN');

  await page.getByRole('combobox', { name: '담당 직원' }).selectOption('이직원');
  await expect.poll(() => queries.at(-1)?.get('assigneeMemberId')).toBe('member-1');
  await page.getByRole('combobox', { name: '상태' }).selectOption('모든 상태');
  await expect.poll(() => queries.at(-1)?.has('status')).toBe(false);
  await page.getByRole('textbox', { name: 'AS 검색' }).fill('서윤');
  await page.getByRole('search').getByRole('button', { name: '검색' }).click();
  await expect.poll(() => queries.at(-1)?.get('q')).toBe('서윤');
  expect(queries.at(-1)?.get('assigneeMemberId')).toBe('member-1');

  await page.getByRole('row', { name: /종이가 자꾸/ }).click();
  await expect(page).toHaveURL('/service-requests/request-1');
});

test('방문한 날과 한 일을 적고, 잘못 적은 기록은 지운다', async ({ page }) => {
  let visits = [VISIT];
  let body: Record<string, unknown> | undefined;
  const calls = await open(page, '/service-requests/request-1', {
    'GET /service-requests/request-1': (route: Route) => json({ ...REQUEST, visits })(route),
    'POST /service-requests/request-1/visits': (route: Route) => {
      body = bodyOf(route);
      visits = [...visits, { ...VISIT, id: 'visit-2', visitedOn: '2026-12-22T00:00:00.000Z', work: '정착기 교환' }];
      return json({ ...REQUEST, visits }, 201)(route);
    },
    'DELETE /service-requests/request-1/visits/visit-1': (route: Route) => {
      visits = visits.slice(1);
      return json({ ...REQUEST, visits })(route);
    },
  });
  const form = page.getByRole('form', { name: '방문 기록' });
  await expect(form.getByLabel('간 날')).toHaveValue('2026-12-22');
  await form.getByLabel('간 날').fill('2026-12-23');
  await form.getByRole('button', { name: '기록 추가' }).click();
  await expect(form.getByText('오늘까지만 적을 수 있어요')).toBeVisible();
  await expect(form.getByText('한 일을 입력하세요')).toBeVisible();
  expect(body).toBeUndefined();

  await form.getByLabel('간 날').fill('2026-12-22');
  await form.getByLabel('한 일').fill('정착기 교환');
  await form.getByRole('button', { name: '기록 추가' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: '정착기 교환' })).toContainText('2026-12-22');
  await expect(form.getByLabel('한 일')).toHaveValue('');
  expect(body).toEqual({ visitedOn: '2026-12-22', work: '정착기 교환' });

  page.once('dialog', (dialog) => void dialog.dismiss());
  await page.getByRole('button', { name: '2026-12-21 방문 기록 지우기' }).click();
  expect(calls).not.toContain('DELETE /service-requests/request-1/visits/visit-1');
  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: '2026-12-21 방문 기록 지우기' }).click();
  await expect(page.getByText('부품 주문')).toHaveCount(0);
});

test('완료하면 고칠 수 없고, 다시 열면 고칠 수 있다', async ({ page }) => {
  let current: typeof REQUEST = REQUEST;
  await open(page, '/service-requests/request-1', {
    'GET /service-requests/request-1': (route: Route) => json(current)(route),
    'POST /service-requests/request-1/complete': (route: Route) => {
      current = DONE;
      return json(current)(route);
    },
    'POST /service-requests/request-1/reopen': (route: Route) => {
      current = REQUEST;
      return json(current)(route);
    },
  });
  await page.getByRole('button', { name: '완료' }).click();
  await expect(page.getByRole('button', { name: '다시 열기' })).toBeVisible();
  await expect(page.getByRole('link', { name: '수정' })).toHaveCount(0);
  await expect(page.getByRole('form', { name: '방문 기록' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /지우기/ })).toHaveCount(0);

  await page.getByRole('button', { name: '다시 열기' }).click();
  await expect(page.getByRole('link', { name: '수정' })).toBeVisible();
});

test('다른 직원이 먼저 끝낸 접수를 취소하면 이유와 바뀐 상태를 보여 준다', async ({ page }) => {
  let current: typeof REQUEST = REQUEST;
  await open(page, '/service-requests/request-1', {
    'GET /service-requests/request-1': (route: Route) => json(current)(route),
    'POST /service-requests/request-1/cancel': (route: Route) => {
      current = DONE;
      return json({ message: '이미 끝난 AS 접수입니다. 고치려면 다시 여세요' }, 409)(route);
    },
  });
  await page.getByRole('button', { name: '접수 취소' }).click();
  await expect(page.getByRole('alert')).toHaveText('이미 끝난 AS 접수입니다. 고치려면 다시 여세요');
  await expect(page.getByRole('button', { name: '다시 열기' })).toBeVisible();
});
