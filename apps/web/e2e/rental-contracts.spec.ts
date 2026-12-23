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

const FEE = { monthlyFee: 80000, monoIncluded: 3000, monoUnitFee: 10, colorIncluded: null, colorUnitFee: null };

const CONTRACT = {
  id: 'contract-1',
  contractNo: 'RC-000001',
  status: 'DRAFT',
  startDate: '2027-01-01T00:00:00.000Z',
  endDate: '2029-12-31T00:00:00.000Z',
  paymentMethod: 'CMS',
  paymentDay: 25,
  allowanceMethod: 'PER_ASSET',
  prorationMethod: 'DAILY',
  inspectionMonths: null as number | null,
  inspectionDay: null as number | null,
  deposit: 300000,
  memo: null,
  createdAt: '2026-12-22T01:00:00.000Z',
  endedAt: null,
  endReason: null,
  renewedFrom: null,
  renewedTo: null,
  partner: { id: 'partner-1', name: '서윤치과' },
  items: [
    {
      id: 'item-1',
      ...FEE,
      fees: [{ effectiveMonth: null, ...FEE }],
      asset: ASSET_1,
      site: { id: 'site-1', name: '접수처' },
      dispatchedAt: null,
      monoStart: null,
      colorStart: null,
      returnedAt: null,
      monoEnd: null,
      colorEnd: null,
      replacesId: null,
      terminatedAt: null as string | null,
      lastReading: null as Record<string, unknown> | null,
      carryOver: null,
      carriedIn: false,
      carriedOut: false,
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
  'GET /company/billing-settings': json({ prorationMethod: 'FULL_MONTH' }),
  'GET /company/inspection-settings': json({ inspectionMonths: 3 }),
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
  await expect(page.getByLabel('정기점검 주기')).toHaveValue('3');
  await page.getByLabel('점검일').fill('15');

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
    // 회사 기본값
    prorationMethod: 'FULL_MONTH',
    inspectionMonths: 3,
    inspectionDay: 15,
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
  await page.getByLabel('점검일').fill('32');
  await pick(page, /^장비 추가/, '', /^AS-00001/);
  await pick(page, /^장비 추가/, '', /^AS-00002/);
  await page.getByLabel('AS-00001 흑백 기본 매수').fill('3000');
  await page.getByLabel('AS-00002 기본 임대료 (원)').fill('5만원');
  await submit();
  await expect(page.getByLabel(/^계약 기간/)).toHaveAccessibleDescription('1~999 사이 개월 수로 입력하세요');
  await expect(page.getByLabel('결제일 (매월)')).toHaveAccessibleDescription('1~31 사이로 입력하세요');
  await expect(page.getByLabel('점검일')).toHaveAccessibleDescription('1~31 사이로 입력하세요');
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
  // 점검하지 않는 계약은 회사 기본값으로 바꾸지 않는다
  await expect(page.getByLabel('정기점검 주기')).toHaveValue('');
  await expect(page.getByLabel('점검일')).toHaveCount(0);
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
    inspectionMonths: null,
    inspectionDay: null,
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
  // 작성 중인 계약에는 해지·AS 접수가 없다
  await expect(page.getByRole('button', { name: '출고', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '해지' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'AS 접수' })).toHaveCount(0);
  await page.getByRole('button', { name: '출고', exact: true }).click();

  const form = page.getByRole('form', { name: '출고' });
  await expect(form.getByRole('checkbox', { name: /AS-00001/ })).toBeChecked();
  await expect(form.getByRole('checkbox', { name: /AS-00002/ })).toBeDisabled();
  await expect(form).toContainText('점검중이라 지금은 출고할 수 없어요');
  await expect(form.getByRole('link', { name: 'AS-00002 장비 보기' })).toHaveAttribute('href', '/assets/asset-2');
  await expect(form.getByRole('link', { name: 'AS-00001 장비 보기' })).toHaveCount(0);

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

test('모두 해지하면 계약이 종료되고, 서버가 거절하면 입력이 남는다', async ({ page }) => {
  let contract: unknown = ACTIVE;
  let reject = true;
  let body: Record<string, unknown> | undefined;
  await mockApi(page, {
    ...loggedIn,
    'GET /rental-contracts/contract-1': (route: Route) => route.fulfill({ json: contract }),
    'POST /rental-contracts/contract-1/terminate': (route: Route) => {
      if (reject) return route.fulfill({ status: 400, json: { message: '지금 나가 있는 장비가 아닙니다' } });
      body = bodyOf(route);
      const date = '2026-02-01T00:00:00.000Z';
      contract = {
        ...ACTIVE,
        status: 'ENDED',
        endedAt: date,
        endReason: '폐업',
        items: [{ ...OUT_ITEM, returnedAt: date, terminatedAt: date, monoEnd: 4200 }],
      };
      return route.fulfill({ status: 201, json: contract });
    },
  });

  await page.goto('/rental-contracts/contract-1');
  await page.getByRole('button', { name: '해지', exact: true }).click();
  const form = page.getByRole('form', { name: '해지' });
  const submit = () => form.getByRole('button', { name: '해지하기' }).click();
  await expect(form).toContainText('계약이 종료돼요');
  await form.getByRole('checkbox').uncheck();
  await expect(form).not.toContainText('계약이 종료돼요');
  await submit();
  await expect(form).toContainText('해지할 장비를 고르세요');
  await form.getByRole('checkbox').check();
  await form.getByLabel(/^해지일/).fill('2026-01-09');
  await form.getByLabel('AS-00001 흑백 카운터').fill('999');
  await submit();
  await expect(form.getByLabel(/^해지일/)).toHaveAccessibleDescription('출고일보다 빠를 수 없어요');
  await expect(form.getByLabel('AS-00001 흑백 카운터')).toHaveAccessibleDescription(
    '출고 때(1,000)보다 작을 수 없어요',
  );

  await form.getByLabel(/^해지일/).fill('2026-02-01');
  await form.getByLabel('AS-00001 흑백 카운터').fill('4200');
  await form.getByLabel('사유').fill('폐업');
  await submit();
  await expect(form.getByRole('alert')).toContainText('지금 나가 있는 장비가 아닙니다');
  await expect(form.getByLabel('AS-00001 흑백 카운터')).toHaveValue('4200');
  reject = false;
  await submit();
  const row = page.getByRole('row', { name: /AS-00001/ });
  for (const text of ['2026-02-01', '흑백 4,200', '해지함']) await expect(row).toContainText(text);
  expect(body).toEqual({ date: '2026-02-01', reason: '폐업', items: [{ itemId: 'item-1', mono: 4200 }] });
  await expect(page.getByRole('heading', { name: '장비 0대' })).toBeVisible();
  await expect(page.getByRole('main')).toContainText('2026-02-01 · 폐업');
  // 해지한 장비에는 AS 접수가 없고, 끝난 계약은 재계약만 할 수 있다
  await expect(row.getByRole('button')).toHaveCount(0);
  await expect(row.getByRole('link', { name: /^AS / })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '해지', exact: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: '재계약' })).toBeVisible();
});

test('아직 나가지 않았거나 이미 반납한 장비는 카운터 없이 해지한다', async ({ page }) => {
  let body: Record<string, unknown> | undefined;
  await mockApi(page, {
    ...loggedIn,
    'GET /rental-contracts/contract-1': json({
      ...ACTIVE,
      items: [
        OUT_ITEM,
        { ...ITEM_1, id: 'item-2', asset: ASSET_2 },
        {
          ...OUT_ITEM,
          id: 'item-3',
          returnedAt: '2026-02-01T00:00:00.000Z',
          monoEnd: 4200,
          asset: { ...ASSET_2, id: 'asset-3', assetNo: 'AS-00003' },
        },
      ],
    }),
    'POST /rental-contracts/contract-1/terminate': (route: Route) => {
      body = bodyOf(route);
      return route.fulfill({ status: 201, json: ACTIVE });
    },
  });

  await page.goto('/rental-contracts/contract-1');
  await page.getByRole('button', { name: '해지', exact: true }).click();
  const form = page.getByRole('form', { name: '해지' });
  await form.getByRole('checkbox', { name: /AS-00002/ }).check();
  await form.getByRole('checkbox', { name: /AS-00003/ }).check();
  await expect(form.getByLabel(/카운터$/)).toHaveCount(0);
  await form.getByLabel(/^해지일/).fill('2026-01-31');
  await form.getByRole('button', { name: '해지하기' }).click();
  await expect(form.getByLabel(/^해지일/)).toHaveAccessibleDescription('반납일보다 빠를 수 없어요');
  await form.getByLabel(/^해지일/).fill('2026-02-03');
  await form.getByRole('button', { name: '해지하기' }).click();
  await expect(form).toHaveCount(0);
  expect(body).toEqual({ date: '2026-02-03', items: [{ itemId: 'item-2' }, { itemId: 'item-3' }] });
});

test('늘릴 개월 수를 넣으면 새 만기일을 계산해 연장한다', async ({ page }) => {
  const contract = { ...ACTIVE, startDate: '2027-01-31T00:00:00.000Z', endDate: '2027-02-28T00:00:00.000Z' };
  let body: Record<string, unknown> | undefined;
  await mockApi(page, {
    ...loggedIn,
    'GET /rental-contracts/contract-1': json(contract),
    'POST /rental-contracts/contract-1/extend': (route: Route) => {
      body = bodyOf(route);
      return route.fulfill({ status: 201, json: contract });
    },
  });

  await page.goto('/rental-contracts/contract-1');
  await page.getByRole('button', { name: '연장', exact: true }).click();
  const form = page.getByRole('form', { name: '연장' });
  await form.getByRole('button', { name: '연장하기' }).click();
  await expect(form.getByLabel(/^늘릴 기간/)).toHaveAccessibleDescription('1~999 사이 개월 수로 입력하세요');
  await form.getByLabel(/^늘릴 기간/).fill('1');
  // 시작일이 31일이라 2월 말일 다음 만기일은 3월 30일
  await expect(form).toContainText('만기일 2027-02-28 → 2027-03-30');
  await form.getByRole('button', { name: '연장하기' }).click();
  await expect(form).toHaveCount(0);
  expect(body).toEqual({ endDate: '2027-03-30' });
});

test('이전 계약 내용이 채워진 화면에서 재계약하고, 계속 쓰는 장비는 반납 없이 출고한다', async ({ page }) => {
  let body: Record<string, unknown> | undefined;
  let dispatched: Record<string, unknown> | undefined;
  const ended = { ...OUT_ITEM, id: 'item-0', terminatedAt: '2026-02-01T00:00:00.000Z', asset: ASSET_2 };
  const renewal = {
    ...CONTRACT,
    id: 'contract-2',
    contractNo: 'RC-000002',
    renewedFrom: { id: 'contract-1', contractNo: 'RC-000001' },
    items: [
      {
        ...ITEM_1,
        asset: OUT_ITEM.asset,
        // 이전 계약에서만 컬러를 검침했다
        carryOver: {
          dispatchedAt: '2026-01-10T00:00:00.000Z',
          monoStart: 1000,
          colorStart: 50,
          lastReading: { readOn: '2026-01-31T00:00:00.000Z', mono: 3600, color: 60 },
        },
      },
    ],
  };
  let current: unknown = renewal;
  await mockApi(page, {
    ...loggedIn,
    'GET /rental-contracts/contract-1': json({ ...ACTIVE, items: [ended, OUT_ITEM] }),
    'POST /rental-contracts': (route: Route) => {
      body = bodyOf(route);
      return route.fulfill({ status: 201, json: renewal });
    },
    'GET /rental-contracts/contract-2': (route: Route) => route.fulfill({ json: current }),
    'POST /rental-contracts/contract-2/dispatch': (route: Route) => {
      dispatched = bodyOf(route);
      current = { ...renewal, status: 'ACTIVE', items: [{ ...OUT_ITEM, carriedIn: true }] };
      return route.fulfill({ status: 201, json: current });
    },
  });

  await page.goto('/rental-contracts/contract-1');
  await page.getByRole('link', { name: '재계약' }).click();
  await expect(page.getByRole('heading', { name: '재계약' })).toBeVisible();
  await expect(page.getByLabel(/^시작일/)).toHaveValue('2030-01-01');
  await expect(page.getByLabel(/^계약 기간/)).toHaveValue('36');
  await expect(page.getByRole('button', { name: '거래처 바꾸기' })).toHaveCount(0);
  await expect(page.getByLabel('AS-00001 기본 임대료 (원)')).toHaveValue('80,000');
  // 이미 해지한 장비는 담지 않는다
  await expect(page.getByLabel('AS-00002 기본 임대료 (원)')).toHaveCount(0);
  await page.getByLabel('AS-00001 기본 임대료 (원)').fill('70000');
  await page.getByRole('button', { name: '등록', exact: true }).click();
  await expect(page).toHaveURL('/rental-contracts/contract-2');
  expect(body).toMatchObject({
    renewedFromId: 'contract-1',
    partnerId: 'partner-1',
    startDate: '2030-01-01',
    endDate: '2032-12-31',
    items: [{ assetId: 'asset-1', siteId: 'site-1', monthlyFee: 70000 }],
  });

  await expect(page.getByRole('link', { name: 'RC-000001' })).toHaveAttribute('href', '/rental-contracts/contract-1');
  await page.getByRole('button', { name: '출고', exact: true }).click();
  const form = page.getByRole('form', { name: '출고' });
  await expect(form.getByRole('checkbox', { name: /AS-00001/ })).toBeChecked();
  await expect(form).toContainText('반납 없이 이어 써요');
  await form.getByLabel(/^출고일/).fill('2026-01-09');
  await expect(form.getByLabel('AS-00001 컬러 카운터')).toHaveAttribute('placeholder', '지난 검침 60');
  await form.getByLabel('AS-00001 흑백 카운터').fill('3599');
  await form.getByLabel('AS-00001 컬러 카운터').fill('70');
  await form.getByRole('button', { name: '출고하기' }).click();
  await expect(form.getByLabel(/^출고일/)).toHaveAccessibleDescription('이전 계약의 출고일보다 빠를 수 없어요');
  await expect(form.getByLabel('AS-00001 흑백 카운터')).toHaveAccessibleDescription(
    '지난 검침(3,600)보다 작을 수 없어요',
  );
  await form.getByLabel(/^출고일/).fill('2026-02-01');
  await form.getByLabel('AS-00001 흑백 카운터').fill('4200');
  await form.getByRole('button', { name: '출고하기' }).click();
  // 넘어온 장비는 출고를 취소할 수 없다
  const row = page.getByRole('row', { name: /AS-00001/ });
  await expect(row).toContainText('이전 계약에서 이어 써요');
  await expect(row.getByRole('link', { name: 'AS 접수' })).toBeVisible();
  await expect(row.getByRole('button')).toHaveCount(0);
  expect(dispatched).toEqual({ date: '2026-02-01', items: [{ itemId: 'item-1', mono: 4200, color: 70 }] });
});

test('재계약으로 넘긴 장비와 새 계약을 이전 계약에서 볼 수 있다', async ({ page }) => {
  const date = '2026-02-01T00:00:00.000Z';
  await mockApi(page, {
    ...loggedIn,
    'GET /rental-contracts/contract-1': json({
      ...ACTIVE,
      status: 'ENDED',
      endedAt: date,
      endReason: '재계약',
      renewedTo: { id: 'contract-2', contractNo: 'RC-000002' },
      items: [{ ...OUT_ITEM, returnedAt: date, terminatedAt: date, monoEnd: 4200, carriedOut: true }],
    }),
  });
  await page.goto('/rental-contracts/contract-1');
  await expect(page.getByRole('row', { name: /AS-00001/ })).toContainText('재계약으로 넘김');
  await expect(page.getByRole('link', { name: 'RC-000002' })).toHaveAttribute('href', '/rental-contracts/contract-2');
  // 한 계약은 한 번만 재계약한다
  await expect(page.getByRole('link', { name: '재계약' })).toHaveCount(0);
});

// 이번 달에서 n달 뒤 (YYYY-MM)
const monthAfter = (n: number) => {
  const now = new Date();
  return new Date(Date.UTC(now.getFullYear(), now.getMonth() + n, 1)).toISOString().slice(0, 7);
};

test('적용할 달을 골라 바꾼 장비의 요금만 보내고, 이력을 보여 준다', async ({ page }) => {
  let contract: unknown = {
    ...ACTIVE,
    items: [OUT_ITEM, { ...OUT_ITEM, id: 'item-2', asset: { ...ASSET_2, status: 'RENTED' } }],
  };
  let body: Record<string, unknown> | undefined;
  await mockApi(page, {
    ...loggedIn,
    'GET /rental-contracts/contract-1': (route: Route) => route.fulfill({ json: contract }),
    'POST /rental-contracts/contract-1/fees': (route: Route) => {
      body = bodyOf(route);
      const fees = [...ITEM_1.fees, { effectiveMonth: `${monthAfter(2)}-01T00:00:00.000Z`, ...FEE, monthlyFee: 90000 }];
      contract = { ...ACTIVE, items: [{ ...OUT_ITEM, fees }] };
      return route.fulfill({ status: 201, json: contract });
    },
  });

  await page.goto('/rental-contracts/contract-1');
  await expect(page.getByRole('table', { name: '요금 이력' })).toHaveCount(0);
  await page.getByRole('button', { name: '요금 변경' }).click();
  const form = page.getByRole('form', { name: '요금 변경' });
  const submit = () => form.getByRole('button', { name: '요금 바꾸기' }).click();
  await expect(form.getByLabel('적용 시작 월')).toHaveValue(monthAfter(1));
  // 검침하지 않는 색은 칸이 없다
  await expect(form.getByLabel('AS-00001 컬러 기본 매수')).toHaveCount(0);
  await submit();
  await expect(form).toContainText('바꾼 요금이 없어요');
  await form.getByLabel('AS-00001 흑백 기본 매수').fill('');
  await form.getByLabel('AS-00001 흑백 초과 단가 (원/장)').fill('');
  await submit();
  await expect(form.getByLabel('AS-00001 흑백 기본 매수')).toHaveAccessibleDescription('비워 둘 수 없어요');
  expect(body).toBeUndefined();

  await form.getByLabel('AS-00001 흑백 기본 매수').fill('3000');
  await form.getByLabel('AS-00001 흑백 초과 단가 (원/장)').fill('10');
  await form.getByLabel('AS-00001 기본 임대료 (원)').fill('90,000');
  await form.getByLabel('적용 시작 월').selectOption(monthAfter(2));
  await submit();
  await expect(form).toHaveCount(0);
  expect(body).toEqual({ effectiveMonth: monthAfter(2), items: [{ itemId: 'item-1', ...FEE, monthlyFee: 90000 }] });
  const history = page.getByRole('table', { name: '요금 이력' });
  await expect(history.getByRole('row')).toHaveText([/적용 시작 월/, /처음.*80,000원/, /90,000원/]);
  // 아직 적용 전이라 지금 임대료는 그대로다
  await expect(page.getByRole('row', { name: /컬러 복합기/ })).toContainText('80,000원');
});

test('합산 계약은 나중 달에 정해 둔 요금과도 초과 단가가 맞아야 한다', async ({ page }) => {
  const later = `${monthAfter(3)}-01T00:00:00.000Z`;
  const fees = [...ITEM_1.fees, { effectiveMonth: later, ...FEE, monthlyFee: 70000 }];
  const calls = await mockApi(page, {
    ...loggedIn,
    'GET /rental-contracts/contract-1': json({
      ...ACTIVE,
      allowanceMethod: 'POOLED',
      items: [
        { ...OUT_ITEM, fees },
        { ...OUT_ITEM, id: 'item-2', asset: { ...ASSET_2, status: 'RENTED' } },
      ],
    }),
  });
  await page.goto('/rental-contracts/contract-1');
  await page.getByRole('button', { name: '요금 변경' }).click();
  const form = page.getByRole('form', { name: '요금 변경' });
  await form.getByLabel('AS-00001 흑백 초과 단가 (원/장)').fill('12');
  await form.getByLabel('AS-00002 흑백 초과 단가 (원/장)').fill('12');
  await form.getByRole('button', { name: '요금 바꾸기' }).click();
  const [year, month] = monthAfter(3).split('-').map(Number);
  await expect(form).toContainText(`${year}년 ${month}월부터 적용하기로 한 요금과 초과 단가가 달라져요`);
  expect(calls).not.toContain('POST /rental-contracts/contract-1/fees');
});

test('고장 난 장비는 AS로 접수하고, 회수한 장비는 AS에서 이어서 처리한다', async ({ page }) => {
  const returned = {
    ...OUT_ITEM,
    id: 'item-2',
    returnedAt: '2026-02-01T00:00:00.000Z',
    monoEnd: 4200,
    asset: ASSET_2,
  };
  let contract: unknown = { ...ACTIVE, items: [OUT_ITEM, returned] };
  await mockApi(page, {
    ...loggedIn,
    'GET /rental-contracts/contract-1': (route: Route) => route.fulfill({ json: contract }),
  });

  await page.goto('/rental-contracts/contract-1');
  await expect(page.getByRole('row', { name: /AS-00001/ }).getByRole('link', { name: 'AS 접수' })).toHaveAttribute(
    'href',
    '/service-requests/new?partnerId=partner-1&rentalItemId=item-1',
  );
  const row = page.getByRole('row', { name: /AS-00002/ });
  await expect(row.getByRole('link', { name: 'AS 접수' })).toHaveCount(0);
  await expect(row.getByRole('link', { name: 'AS 보기' })).toHaveAttribute(
    'href',
    '/service-requests?status=ALL&q=AS-00002',
  );

  // 다른 장비가 대신했으면 더 할 일이 없다
  contract = { ...ACTIVE, items: [returned, { ...OUT_ITEM, replacesId: 'item-2' }] };
  await page.reload();
  await expect(row).toContainText('반납함');
  await expect(row.getByRole('link', { name: /^AS (접수|보기)$/ })).toHaveCount(0);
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
  await expect(page.getByRole('link', { name: 'AS 접수' })).toHaveCount(2);
  for (const name of ['출고 취소', '해지', '연장', '요금 변경']) {
    await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0);
  }
  await expect(page.getByRole('link', { name: '재계약' })).toBeVisible();

  role = 'MANAGER';
  await page.reload();
  await expect(page.getByRole('row', { name: /AS-00002/ }).getByRole('button')).toHaveCount(0);
  await page
    .getByRole('row', { name: /AS-00001/ })
    .getByRole('button', { name: '출고 취소' })
    .click();
  await page.getByLabel('사유').fill('잘못 고름');
  await page.locator('form').getByRole('button', { name: '출고 취소' }).click();
  await expect(page.getByRole('row', { name: /AS-00001/ })).toContainText('대기');
  expect(body).toEqual({ reason: '잘못 고름' });
});

test('진행 중인 계약의 달 중간 계산 방식을 바꾼다', async ({ page }) => {
  let contract: unknown = ACTIVE;
  let body: Record<string, unknown> | undefined;
  await mockApi(page, {
    ...loggedIn,
    'GET /rental-contracts/contract-1': (route: Route) => route.fulfill({ json: contract }),
    'POST /rental-contracts/contract-1/proration-method': (route: Route) => {
      body = bodyOf(route);
      contract = { ...ACTIVE, ...body };
      return route.fulfill({ status: 201, json: contract });
    },
  });

  await page.goto('/rental-contracts/contract-1');
  await page.getByRole('button', { name: '계산 방식 변경' }).click();
  await page.getByText('한 달 치 받기', { exact: true }).click();
  await page.getByRole('button', { name: '바꾸기' }).click();
  await expect(page.getByRole('form', { name: '계산 방식 변경' })).toHaveCount(0);
  await expect(page.getByText('한 달 치 받기')).toBeVisible();
  expect(body).toEqual({ prorationMethod: 'FULL_MONTH' });
});

test('진행 중인 계약의 점검 주기와 점검일을 바꾼다', async ({ page }) => {
  let contract: unknown = { ...ACTIVE, inspectionMonths: 4 };
  const bodies: Record<string, unknown>[] = [];
  await mockApi(page, {
    ...loggedIn,
    'GET /rental-contracts/contract-1': (route: Route) => route.fulfill({ json: contract }),
    'POST /rental-contracts/contract-1/inspection-cycle': (route: Route) => {
      bodies.push(bodyOf(route));
      contract = { ...ACTIVE, ...bodies.at(-1) };
      return route.fulfill({ status: 201, json: contract });
    },
  });

  await page.goto('/rental-contracts/contract-1');
  await expect(page.getByText('4개월마다')).toBeVisible();
  const change = page.getByRole('button', { name: '점검 주기 변경' });
  const form = page.getByRole('form', { name: '점검 주기 변경' });
  await change.click();
  // 목록에 없는 주기도 그대로 보인다
  await expect(form.getByLabel('정기점검 주기')).toHaveValue('4');
  await form.getByLabel('정기점검 주기').selectOption('분기 (3개월마다)');
  await form.getByLabel('점검일').fill('32');
  await form.getByRole('button', { name: '바꾸기' }).click();
  await expect(form.getByLabel('점검일')).toHaveAccessibleDescription('1~31 사이로 입력하세요');
  await form.getByLabel('점검일').fill('15');
  await form.getByRole('button', { name: '바꾸기' }).click();
  await expect(form).toHaveCount(0);
  await expect(page.getByText('분기 15일')).toBeVisible();

  await change.click();
  await form.getByLabel('정기점검 주기').selectOption('점검 안 함');
  await expect(form.getByLabel('점검일')).toHaveCount(0);
  await form.getByRole('button', { name: '바꾸기' }).click();
  await expect(page.getByText('점검 안 함')).toBeVisible();
  expect(bodies).toEqual([
    { inspectionMonths: 3, inspectionDay: 15 },
    { inspectionMonths: null, inspectionDay: null },
  ]);
});
