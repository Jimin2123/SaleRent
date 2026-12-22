import { expect, test, type Page, type Route } from '@playwright/test';

import { ACCESS_TOKEN, json, mockApi } from './mockApi.ts';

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
    },
  ],
};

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
