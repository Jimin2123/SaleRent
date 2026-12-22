import { expect, test, type Page, type Route } from '@playwright/test';

import { ACCESS_TOKEN, json, ME, mockApi } from './mockApi.ts';

const PRODUCT = { id: 'product-1', name: '컬러 복합기', spec: 'A3' };
const ASSET_1 = { id: 'asset-1', assetNo: 'AS-00001', serialNo: 'SN-001', status: 'AVAILABLE', product: PRODUCT };
const ASSET_2 = { id: 'asset-2', assetNo: 'AS-00002', serialNo: null, status: 'INSPECTING', product: PRODUCT };
const PARTNER = { id: 'partner-1', name: '서윤치과', defaultPaymentMethod: 'CMS', defaultPaymentDay: 25 };
const SITES = [
  { id: 'site-1', name: '접수처', isActive: true },
  { id: 'site-2', name: '옛 별관', isActive: false },
];

const CONTRACT = {
  id: 'contract-1',
  contractNo: 'RC-000001',
  status: 'DRAFT',
  startDate: '2027-01-01T00:00:00.000Z',
  endDate: '2029-12-31T00:00:00.000Z',
  paymentMethod: 'CMS',
  paymentDay: 25,
  allowanceMethod: 'PER_ASSET',
  deposit: 300000,
  memo: null,
  createdAt: '2026-12-22T01:00:00.000Z',
  partner: { id: 'partner-1', name: '서윤치과' },
  items: [
    {
      id: 'item-1',
      monthlyFee: 80000,
      monoIncluded: 3000,
      monoUnitFee: 10,
      colorIncluded: null,
      colorUnitFee: null,
      asset: ASSET_1,
      site: { id: 'site-1', name: '접수처' },
      dispatchedAt: null,
      monoStart: null,
      colorStart: null,
      returnedAt: null,
      monoEnd: null,
      colorEnd: null,
      replacesId: null,
    },
  ],
};
const [ITEM_1] = CONTRACT.items;
// 1번 장비가 흑백 카운터 1,000에서 나간 계약
const OUT_ITEM = {
  ...ITEM_1,
  dispatchedAt: '2026-01-10T00:00:00.000Z',
  monoStart: 1000,
  asset: { ...ASSET_1, status: 'RENTED' },
};
const ACTIVE = { ...CONTRACT, status: 'ACTIVE', items: [OUT_ITEM] };

const listOf = (items: unknown[], total = items.length) => json({ items, total, page: 1, size: 20 });

const loggedIn = {
  'POST /auth/refresh': json({ accessToken: ACCESS_TOKEN }),
  'GET /partners': listOf([PARTNER]),
  'GET /partners/partner-1': json({ ...PARTNER, sites: SITES, contacts: [] }),
  'GET /assets': listOf([ASSET_1, ASSET_2]),
};

const bodyOf = (route: Route) => route.request().postDataJSON() as Record<string, unknown>;

// 키워드를 치고 엔터를 누른 뒤 뜬 항목을 고른다
async function pick(page: Page, label: RegExp, keyword: string, option: RegExp) {
  const input = page.getByLabel(label);
  await input.fill(keyword);
  await input.press('Enter');
  await page.getByRole('button', { name: option }).click();
}

test('목록에 계약이 보이고 검색·필터 조건으로 다시 부르며, 만기가 지나면 표시한다', async ({ page }) => {
  const queries: URLSearchParams[] = [];
  const row = { ...CONTRACT, items: undefined, itemCount: 2, monthlyFeeTotal: 130000 };
  await mockApi(page, {
    ...loggedIn,
    'GET /rental-contracts': (route: Route) => {
      queries.push(new URL(route.request().url()).searchParams);
      return listOf([
        row,
        { ...row, id: 'contract-2', contractNo: 'RC-000002', status: 'ACTIVE', endDate: '2020-01-01T00:00:00.000Z' },
      ])(route);
    },
  });

  await page.goto('/');
  await page.getByRole('link', { name: '렌탈 계약' }).click();
  const draft = page.getByRole('row', { name: /RC-000001/ });
  for (const text of ['서윤치과', '2027-01-01 ~ 2029-12-31', '2대', '130,000원', '작성 중']) {
    await expect(draft).toContainText(text);
  }
  await expect(draft).not.toContainText('만기 지남');
  await expect(page.getByRole('row', { name: /RC-000002/ })).toContainText('만기 지남');

  await page.getByLabel('상태').selectOption('DRAFT');
  await expect.poll(() => queries.at(-1)?.get('status')).toBe('DRAFT');
  await page.getByLabel('계약 검색').fill('서윤');
  await page.getByRole('main').getByRole('button', { name: '검색', exact: true }).click();
  await expect.poll(() => queries.at(-1)?.get('q')).toBe('서윤');
});

test('거래처와 장비를 찾아 골라 등록하면 상세로 간다', async ({ page }) => {
  let body: Record<string, unknown> | undefined;
  const assetQueries: URLSearchParams[] = [];
  await mockApi(page, {
    ...loggedIn,
    'GET /assets': (route: Route) => {
      assetQueries.push(new URL(route.request().url()).searchParams);
      return listOf([ASSET_1, ASSET_2])(route);
    },
    'POST /rental-contracts': (route: Route) => {
      body = bodyOf(route);
      return route.fulfill({ status: 201, json: CONTRACT });
    },
    'GET /rental-contracts/contract-1': json(CONTRACT),
  });

  await page.goto('/rental-contracts/new');
  await pick(page, /^거래처/, '서윤', /^서윤치과$/);
  // 결제 조건은 거래처 기본값으로 채운다
  await expect(page.getByLabel('결제 수단')).toHaveValue('CMS');
  await expect(page.getByLabel('결제일 (매월)')).toHaveValue('25');
  await page.getByLabel(/^시작일/).fill('2027-01-01');
  await page.getByLabel(/^계약 기간/).fill('36');
  await expect(page.getByText('만기일 2029-12-31')).toBeVisible();
  await page.getByLabel('보증금 (원)').fill('300,000');

  await pick(page, /^장비 추가/, 'AS', /^AS-00001 .* 대기$/);
  expect(assetQueries[0].get('rentable')).toBe('true');
  // 이미 담은 장비는 다시 나오지 않는다
  await page.getByLabel(/^장비 추가/).press('Enter');
  await expect(page.getByRole('list', { name: '찾은 장비 추가' }).getByRole('button')).toHaveText([
    /^AS-00002 .* 점검중$/,
  ]);
  await page.getByRole('list', { name: '찾은 장비 추가' }).getByRole('button').click();

  // 사용하지 않는 장소는 고를 수 없다
  await expect(page.getByLabel('AS-00001 설치 장소').getByRole('option')).toHaveText(['거래처 주소', '접수처']);
  await page.getByLabel('AS-00001 설치 장소').selectOption('site-1');
  await page.getByLabel('AS-00001 기본 임대료 (원)').fill('80,000');
  await page.getByLabel('AS-00001 흑백 기본 매수').fill('3000');
  await page.getByLabel('AS-00001 흑백 초과 단가 (원/장)').fill('10');
  await page.getByLabel('AS-00002 기본 임대료 (원)').fill('50000');
  await page.getByRole('button', { name: '등록', exact: true }).click();

  await expect(page).toHaveURL('/rental-contracts/contract-1');
  const none = { monoIncluded: null, monoUnitFee: null, colorIncluded: null, colorUnitFee: null };
  expect(body).toEqual({
    partnerId: 'partner-1',
    startDate: '2027-01-01',
    endDate: '2029-12-31',
    paymentMethod: 'CMS',
    paymentDay: 25,
    allowanceMethod: 'PER_ASSET',
    deposit: 300000,
    memo: null,
    items: [
      { assetId: 'asset-1', siteId: 'site-1', monthlyFee: 80000, ...none, monoIncluded: 3000, monoUnitFee: 10 },
      { assetId: 'asset-2', siteId: null, monthlyFee: 50000, ...none },
    ],
  });
});

test('잘못 넣은 칸마다 이유를 보여 주고 저장하지 않는다', async ({ page }) => {
  const calls = await mockApi(page, loggedIn);
  await page.goto('/rental-contracts/new');
  const submit = () => page.getByRole('button', { name: '등록', exact: true }).click();

  await submit();
  for (const text of [
    '거래처를 고르세요',
    '시작일을 입력하세요',
    '1~999 사이 개월 수로 입력하세요',
    '장비를 하나 이상 담으세요',
  ]) {
    await expect(page.getByText(text)).toBeVisible();
  }

  await pick(page, /^거래처/, '', /^서윤치과$/);
  await page.getByLabel(/^시작일/).fill('2027-01-01');
  await page.getByLabel(/^계약 기간/).fill('0');
  await page.getByLabel('결제일 (매월)').fill('32');
  await pick(page, /^장비 추가/, '', /^AS-00001/);
  await pick(page, /^장비 추가/, '', /^AS-00002/);
  await page.getByLabel('AS-00001 흑백 기본 매수').fill('3000');
  await page.getByLabel('AS-00002 기본 임대료 (원)').fill('5만원');
  await submit();
  await expect(page.getByLabel(/^계약 기간/)).toHaveAccessibleDescription('1~999 사이 개월 수로 입력하세요');
  await expect(page.getByLabel('결제일 (매월)')).toHaveAccessibleDescription('1~31 사이로 입력하세요');
  await expect(page.getByLabel('AS-00001 기본 임대료 (원)')).toHaveAccessibleDescription('기본 임대료를 입력하세요');
  await expect(page.getByLabel('AS-00001 흑백 초과 단가 (원/장)')).toHaveAccessibleDescription(
    '기본 매수와 함께 입력하세요',
  );
  await expect(page.getByLabel('AS-00002 기본 임대료 (원)')).toHaveAccessibleDescription(
    '0 이상 정수로 입력하세요 (9자리까지)',
  );

  // 합산 계약은 초과 단가가 모두 같아야 한다
  await page.getByText('계약 합산', { exact: true }).click();
  await page.getByLabel('AS-00001 흑백 초과 단가 (원/장)').fill('10');
  await page.getByLabel('AS-00002 흑백 기본 매수').fill('1000');
  await page.getByLabel('AS-00002 흑백 초과 단가 (원/장)').fill('12');
  await submit();
  await expect(page.getByLabel('AS-00002 흑백 초과 단가 (원/장)')).toHaveAccessibleDescription(
    '합산하는 계약은 초과 단가가 모두 같아야 해요',
  );
  expect(calls).not.toContain('POST /rental-contracts');
});

test('시작일이나 개월 수를 바꾸면 만기일을 다시 계산한다', async ({ page }) => {
  await mockApi(page, loggedIn);
  await page.goto('/rental-contracts/new');
  // 마지막 달에 같은 날짜가 없으면 그 달 말일이 만기일이다
  for (const [start, months, end] of [
    ['2027-01-15', '12', '2028-01-14'],
    ['2027-03-01', '12', '2028-02-29'],
    ['2027-01-31', '1', '2027-02-28'],
    ['2027-01-31', '2', '2027-03-30'],
    ['2027-12-01', '1', '2027-12-31'],
  ]) {
    await page.getByLabel(/^시작일/).fill(start);
    await page.getByLabel(/^계약 기간/).fill(months);
    await expect(page.getByText(`만기일 ${end}`)).toBeVisible();
  }
  await page.getByLabel(/^계약 기간/).fill('3년');
  await expect(page.getByText(/^만기일/)).toHaveCount(0);
});

test('작성 중인 계약을 고치고, 거래처를 바꾸면 설치 장소를 비운다', async ({ page }) => {
  let body: Record<string, unknown> | undefined;
  const other = { id: 'partner-2', name: '동해물산', defaultPaymentMethod: null, defaultPaymentDay: null };
  await mockApi(page, {
    ...loggedIn,
    'GET /partners': listOf([other]),
    'GET /partners/partner-2': json({ ...other, sites: [], contacts: [] }),
    'GET /rental-contracts/contract-1': json(CONTRACT),
    'PATCH /rental-contracts/contract-1': (route: Route) => {
      body = bodyOf(route);
      return route.fulfill({ json: CONTRACT });
    },
  });

  await page.goto('/rental-contracts/contract-1/edit');
  await expect(page.getByLabel(/^시작일/)).toHaveValue('2027-01-01');
  await expect(page.getByLabel(/^계약 기간/)).toHaveValue('36');
  await expect(page.getByLabel('AS-00001 설치 장소')).toHaveValue('site-1');
  await page.getByRole('button', { name: '거래처 바꾸기' }).click();
  await pick(page, /^거래처/, '동해', /^동해물산$/);
  await page.getByRole('button', { name: '저장', exact: true }).click();

  await expect(page).toHaveURL('/rental-contracts/contract-1');
  expect(body).toMatchObject({
    partnerId: 'partner-2',
    startDate: '2027-01-01',
    endDate: '2029-12-31',
    paymentMethod: null,
    paymentDay: null,
    items: [{ assetId: 'asset-1', siteId: null, monthlyFee: 80000, monoIncluded: 3000, colorIncluded: null }],
  });
});

test('상세에서 요금을 보고, 한 번 더 확인한 뒤 취소한다', async ({ page }) => {
  let status = 'DRAFT';
  await mockApi(page, {
    ...loggedIn,
    'GET /rental-contracts/contract-1': (route: Route) => route.fulfill({ json: { ...CONTRACT, status } }),
    'POST /rental-contracts/contract-1/cancel': (route: Route) => {
      status = 'CANCELED';
      return route.fulfill({ status: 201, json: { ...CONTRACT, status } });
    },
  });

  await page.goto('/rental-contracts/contract-1');
  const row = page.getByRole('row', { name: /AS-00001/ });
  for (const text of ['컬러 복합기 (A3)', '접수처', '80,000원', '3,000장 / 10원', '대기']) {
    await expect(row).toContainText(text);
  }
  await expect(page.getByRole('main')).toContainText('매월 25일');
  await expect(page.getByRole('main')).toContainText('2027-01-01 ~ 2029-12-31 (36개월)');

  await page.getByRole('button', { name: '계약 취소' }).click();
  await page.getByRole('button', { name: '닫기' }).click();
  await expect(page.getByRole('button', { name: '취소하기' })).toHaveCount(0);
  await page.getByRole('button', { name: '계약 취소' }).click();
  await page.getByRole('button', { name: '취소하기' }).click();

  // 작성 중이 아니면 수정·취소가 없다
  await expect(page.getByRole('button', { name: '계약 취소' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: '수정' })).toHaveCount(0);
  await page.goto('/rental-contracts/contract-1/edit');
  await expect(page.getByRole('alert')).toHaveText('작성 중인 계약만 고칠 수 있어요');
});

test('대기 중인 장비를 골라 카운터를 넣고 출고한다', async ({ page }) => {
  let contract: unknown = {
    ...CONTRACT,
    items: [ITEM_1, { ...ITEM_1, id: 'item-2', monoIncluded: null, monoUnitFee: null, asset: ASSET_2 }],
  };
  let body: Record<string, unknown> | undefined;
  await mockApi(page, {
    ...loggedIn,
    'GET /rental-contracts/contract-1': (route: Route) => route.fulfill({ json: contract }),
    'POST /rental-contracts/contract-1/dispatch': (route: Route) => {
      body = bodyOf(route);
      contract = ACTIVE;
      return route.fulfill({ status: 201, json: contract });
    },
  });

  await page.goto('/rental-contracts/contract-1');
  // 나간 장비가 없으면 반납·교체가 없다
  await expect(page.getByRole('button', { name: '출고', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '반납' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '교체' })).toHaveCount(0);
  await page.getByRole('button', { name: '출고', exact: true }).click();

  const form = page.getByRole('form', { name: '출고' });
  await expect(form.getByRole('checkbox', { name: /AS-00001/ })).toBeChecked();
  await expect(form.getByRole('checkbox', { name: /AS-00002/ })).toBeDisabled();
  await expect(form).toContainText('점검중이라 지금은 출고할 수 없어요');

  await form.getByLabel(/^출고일/).fill('2999-01-01');
  await form.getByRole('button', { name: '출고하기' }).click();
  await expect(form.getByLabel(/^출고일/)).toHaveAccessibleDescription('앞으로의 날짜는 넣을 수 없어요');
  await expect(form.getByLabel('AS-00001 흑백 카운터')).toHaveAccessibleDescription('카운터를 입력하세요');
  expect(body).toBeUndefined();

  await form.getByLabel(/^출고일/).fill('2026-01-10');
  await form.getByLabel('AS-00001 흑백 카운터').fill('1,000');
  await form.getByRole('button', { name: '출고하기' }).click();
  const row = page.getByRole('row', { name: /AS-00001/ });
  for (const text of ['2026-01-10', '흑백 1,000', '임대중']) await expect(row).toContainText(text);
  expect(body).toEqual({ date: '2026-01-10', items: [{ itemId: 'item-1', mono: 1000 }] });
  await expect(form).toHaveCount(0);
  await expect(page.getByRole('button', { name: '출고', exact: true })).toHaveCount(0);
});

test('반납하면 기록이 남고 임대료 합계에서 빠지며, 서버가 거절하면 입력이 남는다', async ({ page }) => {
  let contract: unknown = ACTIVE;
  let reject = true;
  let body: Record<string, unknown> | undefined;
  await mockApi(page, {
    ...loggedIn,
    'GET /rental-contracts/contract-1': (route: Route) => route.fulfill({ json: contract }),
    'POST /rental-contracts/contract-1/return': (route: Route) => {
      if (reject) return route.fulfill({ status: 400, json: { message: '지금 나가 있는 장비가 아닙니다' } });
      body = bodyOf(route);
      contract = {
        ...ACTIVE,
        items: [{ ...OUT_ITEM, returnedAt: '2026-02-01T00:00:00.000Z', monoEnd: 4200 }],
      };
      return route.fulfill({ status: 201, json: contract });
    },
  });

  await page.goto('/rental-contracts/contract-1');
  await page.getByRole('button', { name: '반납', exact: true }).click();
  const form = page.getByRole('form', { name: '반납' });
  const submit = () => form.getByRole('button', { name: '반납하기' }).click();
  await form.getByRole('checkbox').uncheck();
  await submit();
  await expect(form).toContainText('반납할 장비를 고르세요');
  await form.getByRole('checkbox').check();
  await form.getByLabel(/^반납일/).fill('2026-01-09');
  await form.getByLabel('AS-00001 흑백 카운터').fill('999');
  await submit();
  await expect(form.getByLabel(/^반납일/)).toHaveAccessibleDescription('출고일보다 빠를 수 없어요');
  await expect(form.getByLabel('AS-00001 흑백 카운터')).toHaveAccessibleDescription(
    '출고 때(1,000)보다 작을 수 없어요',
  );

  await form.getByLabel(/^반납일/).fill('2026-02-01');
  await form.getByLabel('AS-00001 흑백 카운터').fill('4200');
  await submit();
  await expect(form.getByRole('alert')).toContainText('처리하지 못했습니다');
  await expect(form.getByLabel('AS-00001 흑백 카운터')).toHaveValue('4200');
  reject = false;
  await submit();
  const row = page.getByRole('row', { name: /AS-00001/ });
  for (const text of ['2026-02-01', '흑백 4,200', '반납함']) await expect(row).toContainText(text);
  expect(body).toEqual({ date: '2026-02-01', items: [{ itemId: 'item-1', mono: 4200 }] });
  await expect(page.getByRole('heading', { name: '장비 0대' })).toBeVisible();
  await expect(row.getByRole('button')).toHaveText(['대체 장비 출고']);
});

test('대기 중인 장비를 찾아 교체한다', async ({ page }) => {
  let body: Record<string, unknown> | undefined;
  let query: URLSearchParams | undefined;
  await mockApi(page, {
    ...loggedIn,
    'GET /assets': (route: Route) => {
      query = new URL(route.request().url()).searchParams;
      return listOf([{ ...ASSET_2, status: 'AVAILABLE' }])(route);
    },
    'GET /rental-contracts/contract-1': json(ACTIVE),
    'POST /rental-contracts/contract-1/items/item-1/replace': (route: Route) => {
      body = bodyOf(route);
      return route.fulfill({ status: 201, json: ACTIVE });
    },
  });

  await page.goto('/rental-contracts/contract-1');
  await page.getByRole('button', { name: '교체', exact: true }).click();
  const form = page.getByRole('form', { name: '교체' });
  await expect(form.getByLabel(/^교체일/)).toBeFocused();
  await form.getByRole('button', { name: '교체하기' }).click();
  await expect(form).toContainText('새로 나갈 장비를 고르세요');
  await pick(page, /^새로 나가는 장비/, 'AS', /^AS-00002/);
  expect(query?.get('status')).toBe('AVAILABLE');
  await form.getByLabel(/^교체일/).fill('2026-02-01');
  await form.getByLabel('사유').fill('정착기 고장');
  await form.getByLabel('AS-00001 흑백 카운터').fill('4200');
  await form.getByLabel('AS-00002 흑백 카운터').fill('7');
  await form.getByRole('button', { name: '교체하기' }).click();
  await expect(form).toHaveCount(0);
  expect(body).toEqual({
    date: '2026-02-01',
    assetId: 'asset-2',
    returned: { mono: 4200 },
    dispatched: { mono: 7 },
    reason: '정착기 고장',
  });
});

test('반납한 장비 대신 다른 장비를 내보내고, 대신한 뒤에는 버튼이 없다', async ({ page }) => {
  const returned = { ...OUT_ITEM, returnedAt: '2026-02-01T00:00:00.000Z', monoEnd: 4200, asset: ASSET_1 };
  let contract: unknown = { ...ACTIVE, items: [returned] };
  let body: Record<string, unknown> | undefined;
  await mockApi(page, {
    ...loggedIn,
    'GET /assets': listOf([{ ...ASSET_2, status: 'AVAILABLE' }]),
    'GET /rental-contracts/contract-1': (route: Route) => route.fulfill({ json: contract }),
    'POST /rental-contracts/contract-1/items/item-1/replace': (route: Route) => {
      body = bodyOf(route);
      const asset = { ...ASSET_2, status: 'RENTED' };
      contract = { ...ACTIVE, items: [returned, { ...OUT_ITEM, id: 'item-2', replacesId: 'item-1', asset }] };
      return route.fulfill({ status: 201, json: contract });
    },
  });

  await page.goto('/rental-contracts/contract-1');
  await page.getByRole('button', { name: '대체 장비 출고' }).click();
  const form = page.getByRole('form', { name: '대체 장비 출고' });
  // 이미 반납해서 앞 장비의 카운터는 받지 않는다
  await expect(form.getByLabel('AS-00001 흑백 카운터')).toHaveCount(0);
  await pick(page, /^새로 나가는 장비/, '', /^AS-00002/);
  await form.getByLabel('AS-00002 흑백 카운터').fill('7');
  await form.getByLabel(/^출고일/).fill('2026-01-31');
  await form.getByRole('button', { name: '출고하기' }).click();
  await expect(form.getByLabel(/^출고일/)).toHaveAccessibleDescription('반납일보다 빠를 수 없어요');
  await form.getByLabel(/^출고일/).fill('2026-02-03');
  await form.getByRole('button', { name: '출고하기' }).click();

  await expect(page.getByRole('row', { name: /AS-00002/ })).toContainText('임대중');
  expect(body).toEqual({ date: '2026-02-03', assetId: 'asset-2', dispatched: { mono: 7 } });
  await expect(page.getByRole('button', { name: '대체 장비 출고' })).toHaveCount(0);
});

test('출고 취소는 매니저 이상에게만, 교체로 나간 장비가 아닐 때만 보인다', async ({ page }) => {
  let contract: unknown = {
    ...ACTIVE,
    items: [OUT_ITEM, { ...OUT_ITEM, id: 'item-2', replacesId: 'item-0', asset: { ...ASSET_2, status: 'RENTED' } }],
  };
  let role = 'STAFF';
  let body: Record<string, unknown> | undefined;
  await mockApi(page, {
    ...loggedIn,
    'GET /auth/me': (route: Route) => route.fulfill({ json: { ...ME, memberships: [{ ...ME.memberships[0], role }] } }),
    'GET /rental-contracts/contract-1': (route: Route) => route.fulfill({ json: contract }),
    'POST /rental-contracts/contract-1/items/item-1/cancel-dispatch': (route: Route) => {
      body = bodyOf(route);
      contract = CONTRACT;
      return route.fulfill({ status: 201, json: contract });
    },
  });

  await page.goto('/rental-contracts/contract-1');
  await expect(page.getByRole('button', { name: '교체', exact: true })).toHaveCount(2);
  await expect(page.getByRole('button', { name: '출고 취소' })).toHaveCount(0);

  role = 'MANAGER';
  await page.reload();
  await expect(page.getByRole('row', { name: /AS-00002/ }).getByRole('button')).toHaveText(['교체']);
  await page
    .getByRole('row', { name: /AS-00001/ })
    .getByRole('button', { name: '출고 취소' })
    .click();
  await page.getByLabel('사유').fill('잘못 고름');
  await page.locator('form').getByRole('button', { name: '출고 취소' }).click();
  await expect(page.getByRole('row', { name: /AS-00001/ })).toContainText('대기');
  expect(body).toEqual({ reason: '잘못 고름' });
});
