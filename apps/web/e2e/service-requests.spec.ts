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
const RENTED_ITEMS = [
  { ...RENTAL_ITEM, asset: { ...RENTAL_ITEM.asset, serialNo: 'SN-1' } },
  { ...RENTAL_ITEM, id: 'item-2', asset: { ...RENTAL_ITEM.asset, id: 'asset-2', assetNo: 'AS-00002', serialNo: null } },
];
// 상세의 장비. 흑백만 검침하고 카운터 1,000에서 나갔다
const DETAIL_ITEM = {
  ...RENTAL_ITEM,
  monoIncluded: 3000,
  colorIncluded: null,
  dispatchedAt: '2026-01-10T00:00:00.000Z',
  monoStart: 1000,
  colorStart: null,
  returnedAt: null as string | null,
  monoEnd: null as number | null,
  colorEnd: null,
  terminatedAt: null as string | null,
  lastReading: null as Record<string, unknown> | null,
  replacedBy: null as Record<string, unknown> | null,
};
const RETURNED_ITEM = { ...DETAIL_ITEM, returnedAt: '2026-12-21T00:00:00.000Z', monoEnd: 4200 };
const REPLACED_ITEM = {
  ...RETURNED_ITEM,
  replacedBy: {
    ...DETAIL_ITEM,
    id: 'item-9',
    asset: { ...RENTAL_ITEM.asset, id: 'asset-9', assetNo: 'AS-00009' },
    dispatchedAt: '2026-12-22T00:00:00.000Z',
    monoStart: 7,
  },
};
const SPARE = { ...RENTAL_ITEM.asset, id: 'asset-9', assetNo: 'AS-00009', serialNo: null, status: 'AVAILABLE' };
const VISIT = {
  id: 'visit-1',
  visitedOn: '2026-12-21T00:00:00.000Z',
  work: '부품 주문',
  parts: [] as Record<string, unknown>[],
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
  startedAt: null as string | null,
  closedAt: null as string | null,
  partner: PARTNER,
  assigneeMember: { id: 'member-1', user: { name: '이직원' } } as { id: string; user: { name: string } } | null,
  rentalItem: DETAIL_ITEM as typeof DETAIL_ITEM | null,
  actorMember: { id: 'member-2', user: { name: '홍길동' } },
  closedByMember: null as { id: string; user: { name: string } } | null,
  inspection: null as Record<string, unknown> | null,
  visits: [VISIT],
  laborFee: 0,
  hasVat: true,
  vatIncluded: false,
  supplyAmount: 0,
  vatAmount: 0,
  totalAmount: 0,
  paidAmount: 0,
  dueDate: null as string | null,
};
const DONE_STATE = {
  status: 'DONE',
  closedAt: '2026-12-22T02:00:00.000Z',
  closedByMember: { id: 'member-1', user: { name: '이직원' } },
};
const DONE = { ...REQUEST, ...DONE_STATE };
const contact = (id: string, name: string, phone: string | null, more = {}) => ({
  id,
  name,
  phone,
  title: null,
  department: null,
  email: null,
  isPrimary: false,
  isActive: true,
  memo: null,
  ...more,
});
const CONTACTS = [
  contact('contact-1', '김실장', '010-1234-5678', { title: '실장', department: '행정실', isPrimary: true }),
  contact('contact-2', '최원장', null),
  contact('contact-3', '옛담당', '010-0000-0000', { isActive: false }),
];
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
    'GET /service-requests/rented-items': json(RENTED_ITEMS),
    'GET /service-requests/request-1': json(REQUEST),
    ...handlers,
  });
  await page.goto(path);
  return calls;
}

test('끝나지 않은 AS가 먼저 보이고 상태, 담당, 검색어로 찾는다', async ({ page }) => {
  const queries: URLSearchParams[] = [];
  await open(page, '/', {
    'GET /service-requests': (route: Route) => {
      queries.push(new URL(route.request().url()).searchParams);
      return listOf([
        { ...REQUEST, id: 'request-2', symptom: '줄이 생겨요', visitDueOn: '2026-12-21T00:00:00.000Z' },
        { ...REQUEST, status: 'IN_PROGRESS', startedAt: '2026-12-21T03:00:00.000Z' },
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
  await expect(page.getByRole('row', { name: /종이가 자꾸/ })).toContainText('진행 중');
  await expect(page.getByRole('row', { name: /줄이 생겨요/ }).getByText('접수', { exact: true })).toBeVisible();
  await expect(page.getByRole('row', { name: /연결 안 됨/ })).toContainText('미정');
  // 끝난 접수는 예정일이 지났어도 표시하지 않는다
  await expect(page.getByRole('row', { name: /소음/ })).not.toContainText('지남');
  expect(queries.at(-1)?.get('status')).toBe('UNFINISHED');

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

test('거래처에 나가 있는 장비를 골라 접수한다', async ({ page }) => {
  let body: Record<string, unknown> | undefined;
  let rentedQuery: URLSearchParams | undefined;
  await open(page, '/service-requests/new', {
    'GET /service-requests/rented-items': (route: Route) => {
      rentedQuery = new URL(route.request().url()).searchParams;
      return json(RENTED_ITEMS)(route);
    },
    'POST /service-requests': (route: Route) => {
      body = bodyOf(route);
      return json(REQUEST, 201)(route);
    },
  });
  await page.getByRole('textbox', { name: '거래처' }).fill('서윤');
  await page.getByRole('textbox', { name: '거래처' }).press('Enter');
  await page.getByRole('button', { name: '서윤치과' }).click();

  await page.getByRole('button', { name: '접수', exact: true }).click();
  await expect(page.getByText('고장 난 장비를 고르세요')).toBeVisible();
  await expect(page.getByText('증상을 입력하세요')).toBeVisible();
  expect(body).toBeUndefined();
  expect(rentedQuery?.get('partnerId')).toBe('partner-1');

  await page.getByRole('radio', { name: 'AS-00001 · 컬러 복합기 (A3) · SN-1 · 접수처' }).check();
  await page.getByRole('textbox', { name: '증상' }).fill(' 종이가 자꾸 걸려요 ');
  await page.getByRole('textbox', { name: '이름' }).fill('김실장');
  await page.getByRole('textbox', { name: '전화번호' }).fill('01012345678');
  // 정지한 직원은 담당으로 고를 수 없다
  await expect(page.getByRole('option', { name: '박정지' })).toHaveCount(0);
  await page.getByRole('combobox', { name: '담당 직원' }).selectOption('이직원');
  await page.getByLabel('방문 예정일').fill('2026-12-24');
  await page.getByRole('button', { name: '접수', exact: true }).click();

  await expect(page).toHaveURL('/service-requests/request-1');
  expect(body).toEqual({
    partnerId: 'partner-1',
    rentalItemId: 'item-1',
    symptom: '종이가 자꾸 걸려요',
    contactName: '김실장',
    contactPhone: '010-1234-5678',
    assigneeMemberId: 'member-1',
    visitDueOn: '2026-12-24',
  });
});

test('임대 장비가 아니면 증상만 적어 접수한다', async ({ page }) => {
  let body: Record<string, unknown> | undefined;
  await open(page, '/service-requests/new?partnerId=partner-1', {
    'GET /service-requests/rented-items': json([]),
    'POST /service-requests': (route: Route) => {
      body = bodyOf(route);
      return json({ message: '거래처를 찾을 수 없습니다' }, 404)(route);
    },
  });
  await expect(page.getByText('이 거래처에 나가 있는 임대 장비가 없어요')).toBeVisible();
  await page.getByRole('radio', { name: '우리가 빌려준 장비가 아니에요' }).check();
  await page.getByRole('textbox', { name: '증상' }).fill('연결 안 됨');
  await page.getByRole('button', { name: '접수', exact: true }).click();

  // 실패하면 적은 내용을 두고 이유를 보여 준다
  await expect(page.getByRole('alert')).toHaveText('거래처를 찾을 수 없습니다');
  await expect(page.getByRole('textbox', { name: '증상' })).toHaveValue('연결 안 됨');
  expect(body).toEqual({
    partnerId: 'partner-1',
    rentalItemId: null,
    symptom: '연결 안 됨',
    contactName: null,
    contactPhone: null,
    assigneeMemberId: null,
    visitDueOn: null,
  });
});

test('접수 내용을 고친다. 이미 회수한 장비와 퇴사한 담당은 그대로 둘 수 있다', async ({ page }) => {
  let body: Record<string, unknown> | undefined;
  await open(page, '/service-requests/request-1', {
    'GET /members': json([]),
    'GET /service-requests/rented-items': json([RENTED_ITEMS[1]]),
    'PATCH /service-requests/request-1': (route: Route) => {
      body = bodyOf(route);
      return json(REQUEST)(route);
    },
  });
  await page.getByRole('link', { name: '수정' }).click();
  await expect(page.getByRole('radio', { name: /AS-00001/ })).toBeChecked();
  await expect(page.getByRole('combobox', { name: '담당 직원' })).toHaveValue('member-1');
  await page.getByRole('textbox', { name: '증상' }).fill('줄이 생겨요');
  await page.getByRole('textbox', { name: '이름' }).fill('');
  await page.getByLabel('방문 예정일').fill('');
  await page.getByRole('button', { name: '저장' }).click();

  await expect(page).toHaveURL('/service-requests/request-1');
  expect(body).toEqual({
    rentalItemId: 'item-1',
    symptom: '줄이 생겨요',
    contactName: null,
    contactPhone: '010-1234-5678',
    assigneeMemberId: 'member-1',
    visitDueOn: null,
  });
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
  expect(body).toEqual({ visitedOn: '2026-12-22', work: '정착기 교환', parts: [] });

  page.once('dialog', (dialog) => void dialog.dismiss());
  await page.getByRole('button', { name: '2026-12-21 방문 기록 지우기' }).click();
  expect(calls).not.toContain('DELETE /service-requests/request-1/visits/visit-1');
  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: '2026-12-21 방문 기록 지우기' }).click();
  await expect(page.getByText('부품 주문')).toHaveCount(0);
});

test('방문해서 쓴 소모품을 골라 적고, 지우기 전에 재고로 돌아온다고 알려 준다', async ({ page }) => {
  const stock = (id: string, name: string, spec: string | null, quantity: number) => ({
    product: {
      id,
      name,
      spec,
      unit: 'PIECE',
      status: 'ACTIVE',
      defaultSalePrice: 30000,
      category: { id: 'c', name: '소모품', parent: null },
    },
    quantity,
  });
  const toner = stock('toner-1', '검정 토너', 'C3530용', 3);
  const drum = stock('drum-1', '드럼', null, 1);
  let visits = [VISIT];
  let query: URLSearchParams | undefined;
  const bodies: Record<string, unknown>[] = [];
  await open(page, '/service-requests/request-1', {
    'GET /service-requests/request-1': (route: Route) => json({ ...REQUEST, visits })(route),
    'GET /stocks': (route: Route) => {
      query = new URL(route.request().url()).searchParams;
      return listOf([toner, drum])(route);
    },
    'POST /service-requests/request-1/visits': (route: Route) => {
      bodies.push(bodyOf(route));
      // 화면에서 고른 뒤 다른 직원이 먼저 쓴 경우
      if (bodies.length === 1) return json({ message: '검정 토너: 재고가 부족합니다 (지금 1개)' }, 400)(route);
      const parts = [{ id: 'part-1', product: toner.product, quantity: 2, unitPrice: 5000, amount: 10000 }];
      visits = [{ ...VISIT, id: 'visit-2', visitedOn: '2026-12-22T00:00:00.000Z', work: '토너 교환', parts }];
      return json({ ...REQUEST, visits }, 201)(route);
    },
  });
  const form = page.getByRole('form', { name: '방문 기록' });
  const picker = form.getByRole('textbox', { name: '쓴 소모품 (선택)' });
  await form.getByLabel('한 일').fill('토너 교환');
  await picker.press('Enter');
  await form.getByRole('button', { name: '검정 토너 (C3530용) · 재고 3개' }).click();
  expect(query?.get('status')).toBe('ACTIVE');
  // 이미 고른 것은 다시 나오지 않고, 잘못 고른 것은 뺀다
  await picker.press('Enter');
  await expect(form.getByRole('button', { name: /^검정 토너 \(/ })).toHaveCount(0);
  await form.getByRole('button', { name: '드럼 · 재고 1개' }).click();
  await form.getByRole('button', { name: '드럼 빼기' }).click();

  const quantity = form.getByLabel('검정 토너 수량');
  await expect(quantity).toHaveValue('1');
  for (const [value, message] of [
    ['', '1 이상 입력하세요'],
    ['4', '재고가 3개뿐이에요'],
  ]) {
    await quantity.fill(value);
    await form.getByRole('button', { name: '기록 추가' }).click();
    await expect(quantity).toHaveAccessibleDescription(message);
  }
  await quantity.fill('2');
  // 빌려준 장비의 AS는 무상으로 시작한다
  const price = form.getByLabel('검정 토너 단가');
  await expect(price).toHaveValue('0');
  await price.fill('');
  await form.getByRole('button', { name: '기록 추가' }).click();
  await expect(price).toHaveAccessibleDescription('단가를 입력하세요. 무상이면 0');
  expect(bodies).toEqual([]);

  // 실패하면 적은 내용을 그대로 둔다
  await price.fill('5000');
  await form.getByRole('button', { name: '기록 추가' }).click();
  await expect(form.getByRole('alert')).toHaveText('검정 토너: 재고가 부족합니다 (지금 1개)');
  await expect(quantity).toHaveValue('2');
  await form.getByRole('button', { name: '기록 추가' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: '토너 교환' })).toContainText(
    '쓴 소모품: 검정 토너 (C3530용) 2개',
  );
  await expect(quantity).toHaveCount(0);
  expect(bodies[1]).toEqual({
    visitedOn: '2026-12-22',
    work: '토너 교환',
    parts: [{ productId: 'toner-1', quantity: 2, unitPrice: 5000 }],
  });

  let message = '';
  page.once('dialog', (dialog) => {
    message = dialog.message();
    void dialog.dismiss();
  });
  await page.getByRole('button', { name: '2026-12-22 방문 기록 지우기' }).click();
  expect(message).toContain('쓴 소모품은 재고로 돌아와요');
});

test('수리비와 소모품 단가, 부가세를 적으면 합계가 바뀌고, 완료하면 저장한 뒤 끝낸다', async ({ page }) => {
  const part = {
    id: 'part-1',
    product: { id: 'toner-1', name: '검정 토너', spec: null, unit: 'PIECE' },
    quantity: 2,
    unitPrice: 30000,
    amount: 60000,
  };
  let current = {
    ...REQUEST,
    rentalItem: null as typeof REQUEST.rentalItem,
    visits: [{ ...VISIT, parts: [part] }],
    supplyAmount: 60000,
    vatAmount: 6000,
    totalAmount: 66000,
  };
  const sent: unknown[] = [];
  await open(page, '/service-requests/request-1', {
    'GET /service-requests/request-1': (route: Route) => json(current)(route),
    'PUT /service-requests/request-1/charge': (route: Route) => {
      const body = bodyOf(route);
      sent.push(body);
      const amounts = { supplyAmount: 90000, vatAmount: 0, totalAmount: 90000 };
      const visits = [{ ...VISIT, parts: [{ ...part, unitPrice: 25000, amount: 50000 }] }];
      current = { ...current, ...amounts, visits, laborFee: 40000, hasVat: false };
      return json(current)(route);
    },
    'POST /service-requests/request-1/complete': (route: Route) => {
      sent.push('complete');
      current = { ...current, ...DONE_STATE, dueDate: '2027-01-10T00:00:00.000Z' };
      return json(current)(route);
    },
  });
  const card = page.getByRole('form', { name: 'AS 청구금액' });
  await expect(card).toContainText('합계 66,000원');
  await expect(card.getByRole('button', { name: '금액 저장' })).toBeDisabled();

  await card.getByLabel('수리비').fill('사만원');
  await expect(card.getByLabel('수리비')).toHaveAccessibleDescription('0 이상 정수로 입력하세요 (9자리까지)');
  await page.getByRole('button', { name: '완료' }).click();
  await expect(page.getByText('청구금액을 다시 확인하세요')).toBeVisible();
  expect(sent).toEqual([]);

  await card.getByLabel('수리비').fill('40000');
  await card.getByLabel('2026-12-21 검정 토너 2개 단가').fill('25000');
  await expect(card).toContainText('공급가액 90,000원 + 부가세 9,000원 = 합계 99,000원');
  await card.getByText('부가세 받기').click();
  await expect(card).toContainText('공급가액 90,000원 + 부가세 0원 = 합계 90,000원');

  await page.getByRole('button', { name: '완료' }).click();
  await expect(page.getByRole('link', { name: '입금 기록' })).toHaveAttribute(
    'href',
    '/payments/new?partnerId=partner-1',
  );
  expect(sent).toEqual([{ laborFee: 40000, hasVat: false, parts: [{ id: 'part-1', unitPrice: 25000 }] }, 'complete']);
  // 끝난 뒤에는 금액만 보인다
  await expect(card.getByRole('textbox')).toHaveCount(0);
  await expect(card).toContainText('합계 90,000원');
  await expect(page.getByText('2027-01-10')).toBeVisible();
});

test('정기점검에서 고친 AS는 어느 점검이었는지 보여 준다', async ({ page }) => {
  const inspection = { id: 'inspection-1', inspectedOn: '2026-12-21T00:00:00.000Z', contractId: 'contract-1' };
  await open(page, '/service-requests/request-1', {
    'GET /service-requests/request-1': json({ ...DONE, inspection }),
  });
  await expect(page.getByRole('link', { name: '2026-12-21 점검에서 고침' })).toHaveAttribute(
    'href',
    '/rental-contracts/contract-1',
  );
});

test('접수한 AS를 직접 시작하면 진행 중이 된다', async ({ page }) => {
  let current: typeof REQUEST = REQUEST;
  await open(page, '/service-requests/request-1', {
    'GET /service-requests/request-1': (route: Route) => json(current)(route),
    'POST /service-requests/request-1/start': (route: Route) => {
      current = { ...REQUEST, status: 'IN_PROGRESS', startedAt: '2026-12-22T03:00:00.000Z' };
      return json(current)(route);
    },
  });
  await page.getByRole('button', { name: '진행 시작' }).click();
  await expect(page.getByText('진행 중', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '진행 시작' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: '수정' })).toBeVisible();
  await expect(page.getByRole('form', { name: '방문 기록' })).toBeVisible();
  await expect(page.getByRole('button', { name: '완료' })).toBeVisible();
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

test('끝난 접수의 수정 주소로 들어가면 고칠 수 없다고 알려 준다', async ({ page }) => {
  await open(page, '/service-requests/request-1/edit', { 'GET /service-requests/request-1': json(DONE) });
  await expect(page.getByRole('alert')).toHaveText('끝난 AS는 고칠 수 없어요. 고치려면 다시 여세요');
  await expect(page.getByRole('textbox', { name: '증상' })).toHaveCount(0);
});

test('장비 상세에서 그 장비의 지난 AS를 본다', async ({ page }) => {
  let query: URLSearchParams | undefined;
  await open(page, '/assets/asset-1', {
    'GET /assets/asset-1': json({
      ...RENTAL_ITEM.asset,
      serialNo: 'SN-1',
      status: 'RENTED',
      purchasedAt: null,
      purchasePrice: null,
      purchasedFromPartner: null,
      memo: null,
      createdAt: '2026-12-01T00:00:00.000Z',
    }),
    'GET /assets/asset-1/histories': json([]),
    'GET /rental-contracts': listOf([]),
    'GET /service-requests': (route: Route) => {
      query = new URL(route.request().url()).searchParams;
      return listOf([DONE])(route);
    },
  });
  await expect(page.getByRole('link', { name: '종이가 자꾸 걸려요' })).toHaveAttribute(
    'href',
    '/service-requests/request-1',
  );
  expect(query?.get('assetId')).toBe('asset-1');
  expect(query?.has('status')).toBe(false);
});

test('계약에서 넘어오면 그 장비가 골라져 있고, 그사이 회수한 장비면 다시 고르게 한다', async ({ page }) => {
  await open(page, '/service-requests/new?partnerId=partner-1&rentalItemId=item-2');
  await expect(page.getByRole('radio', { name: /AS-00002/ })).toBeChecked();
  await page.goto('/service-requests/new?partnerId=partner-1&rentalItemId=item-7');
  await page.getByRole('button', { name: '접수', exact: true }).click();
  await expect(page.getByText('고장 난 장비를 고르세요')).toBeVisible();
});

test('AS에서 대기 중인 장비를 찾아 교체한다', async ({ page }) => {
  let item = DETAIL_ITEM;
  let body: Record<string, unknown> | undefined;
  let query: URLSearchParams | undefined;
  await open(page, '/service-requests/request-1', {
    'GET /service-requests/request-1': (route: Route) => json({ ...REQUEST, rentalItem: item })(route),
    'GET /assets': (route: Route) => {
      query = new URL(route.request().url()).searchParams;
      return listOf([SPARE])(route);
    },
    'POST /service-requests/request-1/replace': (route: Route) => {
      body = bodyOf(route);
      item = REPLACED_ITEM;
      return json({ ...REQUEST, rentalItem: item })(route);
    },
  });
  await page.getByRole('button', { name: '교체', exact: true }).click();
  const form = page.getByRole('form', { name: '교체' });
  await form.getByRole('button', { name: '교체하기' }).click();
  await expect(form).toContainText('새로 나갈 장비를 고르세요');
  await form.getByLabel(/^새로 나가는 장비/).press('Enter');
  await form.getByRole('button', { name: /^AS-00009/ }).click();
  expect(query?.get('status')).toBe('AVAILABLE');
  await form.getByLabel('AS-00001 흑백 카운터').fill('999');
  await form.getByLabel('AS-00009 흑백 카운터').fill('7');
  await form.getByRole('button', { name: '교체하기' }).click();
  await expect(form.getByLabel('AS-00001 흑백 카운터')).toHaveAccessibleDescription(
    '출고 때(1,000)보다 작을 수 없어요',
  );
  await form.getByLabel('AS-00001 흑백 카운터').fill('4200');
  await form.getByRole('button', { name: '교체하기' }).click();

  await expect(page.getByRole('link', { name: 'AS-00009' })).toHaveAttribute('href', '/assets/asset-9');
  await expect(page.getByRole('main')).toContainText('흑백 4,200');
  expect(body).toEqual({
    date: '2026-12-22',
    assetId: 'asset-9',
    returned: { mono: 4200 },
    dispatched: { mono: 7 },
  });
  // 이미 바꾼 장비는 다시 바꿀 수 없다
  for (const name of ['교체', '회수만 하기', '대체 장비 출고']) {
    await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0);
  }
});

test('장비만 먼저 회수하고, 나중에 대체 장비를 보낸다', async ({ page }) => {
  let item = DETAIL_ITEM;
  const bodies: Record<string, unknown>[] = [];
  await open(page, '/service-requests/request-1', {
    'GET /service-requests/request-1': (route: Route) => json({ ...REQUEST, rentalItem: item })(route),
    'GET /assets': listOf([SPARE]),
    'POST /service-requests/request-1/return': (route: Route) => {
      bodies.push(bodyOf(route));
      item = RETURNED_ITEM;
      return json({ ...REQUEST, rentalItem: item })(route);
    },
    'POST /service-requests/request-1/replace': (route: Route) => {
      bodies.push(bodyOf(route));
      item = REPLACED_ITEM;
      return json({ ...REQUEST, rentalItem: item })(route);
    },
  });
  await page.getByRole('button', { name: '회수만 하기' }).click();
  const returnForm = page.getByRole('form', { name: '회수' });
  await returnForm.getByLabel(/^회수일/).fill('2026-01-09');
  await returnForm.getByRole('button', { name: '회수하기' }).click();
  await expect(returnForm.getByLabel(/^회수일/)).toHaveAccessibleDescription('출고일보다 빠를 수 없어요');
  await expect(returnForm.getByLabel('AS-00001 흑백 카운터')).toHaveAccessibleDescription('카운터를 입력하세요');
  await returnForm.getByLabel(/^회수일/).fill('2026-12-21');
  await returnForm.getByLabel('AS-00001 흑백 카운터').fill('4,200');
  await returnForm.getByRole('button', { name: '회수하기' }).click();

  await expect(page.getByRole('link', { name: '장비 상세' })).toHaveAttribute('href', '/assets/asset-1');
  await page.getByRole('button', { name: '대체 장비 출고' }).click();
  const form = page.getByRole('form', { name: '대체 장비 출고' });
  // 이미 회수해서 앞 장비의 카운터는 받지 않는다
  await expect(form.getByLabel('AS-00001 흑백 카운터')).toHaveCount(0);
  await form.getByLabel(/^새로 나가는 장비/).press('Enter');
  await form.getByRole('button', { name: /^AS-00009/ }).click();
  await form.getByLabel('AS-00009 흑백 카운터').fill('7');
  await form.getByLabel(/^출고일/).fill('2026-12-20');
  await form.getByRole('button', { name: '출고하기' }).click();
  await expect(form.getByLabel(/^출고일/)).toHaveAccessibleDescription('반납일보다 빠를 수 없어요');
  await form.getByLabel(/^출고일/).fill('2026-12-22');
  await form.getByRole('button', { name: '출고하기' }).click();

  await expect(page.getByRole('link', { name: 'AS-00009' })).toBeVisible();
  expect(bodies).toEqual([
    { date: '2026-12-21', mono: 4200 },
    { date: '2026-12-22', assetId: 'asset-9', dispatched: { mono: 7 } },
  ]);
});

test('검침한 장비는 지난 검침보다 작은 카운터나 빠른 날짜로 회수할 수 없다', async ({ page }) => {
  let body: Record<string, unknown> | undefined;
  await open(page, '/service-requests/request-1', {
    'GET /service-requests/request-1': json({
      ...REQUEST,
      rentalItem: { ...DETAIL_ITEM, lastReading: { readOn: '2026-12-21T00:00:00.000Z', mono: 1300, color: null } },
    }),
    'POST /service-requests/request-1/return': (route: Route) => {
      body = bodyOf(route);
      return json({ ...REQUEST, rentalItem: RETURNED_ITEM })(route);
    },
  });
  await page.getByRole('button', { name: '회수만 하기' }).click();
  const form = page.getByRole('form', { name: '회수' });
  const counter = form.getByLabel('AS-00001 흑백 카운터');
  await expect(counter).toHaveAttribute('placeholder', '지난 검침 1,300');
  await counter.fill('1299');
  await form.getByLabel(/^회수일/).fill('2026-12-20');
  await form.getByRole('button', { name: '회수하기' }).click();
  await expect(counter).toHaveAccessibleDescription('지난 검침(1,300)보다 작을 수 없어요');
  await expect(form.getByLabel(/^회수일/)).toHaveAccessibleDescription('마지막 검침일보다 빠를 수 없어요');
  expect(body).toBeUndefined();

  await counter.fill('1300');
  await form.getByLabel(/^회수일/).fill('2026-12-22');
  await form.getByRole('button', { name: '회수하기' }).click();
  await expect(form).toHaveCount(0);
  expect(body).toEqual({ date: '2026-12-22', mono: 1300 });
});

test('끝난 접수, 해지한 장비, 임대 장비가 아닌 접수에는 교체와 회수가 없다', async ({ page }) => {
  let current: unknown = { ...DONE, rentalItem: RETURNED_ITEM };
  await open(page, '/service-requests/request-1', {
    'GET /service-requests/request-1': (route: Route) => json(current)(route),
  });
  const buttons = page.getByRole('button', { name: /^(교체|회수만 하기|대체 장비 출고)$/ });
  await expect(page.getByRole('main')).toContainText('흑백 4,200');
  await expect(buttons).toHaveCount(0);

  current = { ...REQUEST, rentalItem: { ...RETURNED_ITEM, terminatedAt: '2026-12-21T00:00:00.000Z' } };
  await page.reload();
  await expect(page.getByText('계약에서 해지한 장비예요')).toBeVisible();
  await expect(buttons).toHaveCount(0);

  current = { ...REQUEST, rentalItem: null };
  await page.reload();
  await expect(page.getByRole('button', { name: '완료' })).toBeVisible();
  await expect(page.getByRole('heading', { name: '장비 교체·회수' })).toHaveCount(0);
});

test('연락할 사람을 거래처 담당자에서 고르거나 직접 쓴다', async ({ page }) => {
  let body: Record<string, unknown> | undefined;
  await open(page, '/service-requests/new?partnerId=partner-1&rentalItemId=item-1', {
    'GET /partners/partner-1': json({ ...PARTNER, contacts: CONTACTS, sites: [] }),
    'POST /service-requests': (route: Route) => {
      body = bodyOf(route);
      return json(REQUEST, 201)(route);
    },
  });
  const picker = page.getByRole('combobox', { name: '거래처 담당자' });
  const name = page.getByRole('textbox', { name: '이름' });
  const phone = page.getByRole('textbox', { name: '전화번호' });
  // 쓰지 않는 담당자는 고를 수 없다
  await expect(picker.getByRole('option')).toHaveText([
    '직접 입력',
    '김실장 · 행정실 · 실장 · 010-1234-5678',
    '최원장',
  ]);
  await expect(picker).toHaveValue('');

  await picker.selectOption('contact-1');
  await expect(name).toHaveValue('김실장');
  await expect(phone).toHaveValue('010-1234-5678');
  // 전화번호가 없는 담당자면 앞사람의 번호를 남기지 않고, 번호를 쓰면 직접 입력이 된다
  await picker.selectOption('contact-2');
  await expect(phone).toHaveValue('');
  await phone.fill('01099998888');
  await expect(picker).toHaveValue('');
  await expect(name).toHaveValue('최원장');

  await page.getByRole('textbox', { name: '증상' }).fill('종이 걸림');
  await page.getByRole('button', { name: '접수', exact: true }).click();
  await expect(page).toHaveURL('/service-requests/request-1');
  expect(body).toMatchObject({ contactName: '최원장', contactPhone: '010-9999-8888' });
});

test('접수를 고칠 때 저장된 담당자면 골라져 있고, 직접 입력으로 바꾸면 비운다', async ({ page }) => {
  await open(page, '/service-requests/request-1/edit', {
    'GET /partners/partner-1': json({ ...PARTNER, contacts: CONTACTS, sites: [] }),
  });
  const picker = page.getByRole('combobox', { name: '거래처 담당자' });
  await expect(picker).toHaveValue('contact-1');
  await picker.selectOption('직접 입력');
  await expect(page.getByRole('textbox', { name: '이름' })).toHaveValue('');
  await expect(page.getByRole('textbox', { name: '전화번호' })).toHaveValue('');
});
