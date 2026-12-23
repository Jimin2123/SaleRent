import { expect, test, type Page, type Route } from '@playwright/test';

import { ACCESS_TOKEN, json, ME, mockApi, type ApiHandlers } from './mockApi.ts';

const TONER = {
  id: 'product-1',
  name: '토너 A',
  spec: '검정',
  unit: 'BOX',
  defaultSalePrice: 30000,
  asset: null,
  stock: 5,
};
const PRINTER = {
  id: 'asset-1',
  name: '복합기 X',
  spec: null,
  unit: 'DEVICE',
  defaultSalePrice: null,
  asset: { assetNo: 'AS-000001', serialNo: 'SN-1' },
  stock: null,
};

const SALE = {
  id: 'sale-1',
  saleNo: 'SL-000001',
  status: 'SHIPPED',
  soldOn: '2026-12-22T00:00:00.000Z',
  shippedOn: '2026-12-22T00:00:00.000Z',
  vatIncluded: false,
  supplyAmount: 560000,
  vatAmount: 56000,
  totalAmount: 616000,
  dueDate: '2027-01-10T00:00:00.000Z',
  paymentMethod: null,
  memo: null,
  createdAt: '2026-12-22T03:00:00.000Z',
  canceledAt: null,
  partner: { id: 'partner-1', name: '서윤치과' },
  paidAmount: 0,
};
const DETAIL = {
  ...SALE,
  actorMember: { id: 'member-1', user: { name: '이직원' } },
  canceledByMember: null,
  items: [
    {
      id: 'item-1',
      quantity: 2,
      unitPrice: 30000,
      amount: 60000,
      product: { id: 'product-1', name: '토너 A', spec: '검정', unit: 'BOX' },
      asset: null,
    },
    {
      id: 'item-2',
      quantity: 1,
      unitPrice: 500000,
      amount: 500000,
      product: { id: 'product-2', name: '복합기 X', spec: null, unit: 'DEVICE' },
      asset: { id: 'asset-1', assetNo: 'AS-000001', serialNo: 'SN-1' },
    },
  ],
};
const listOf = (items: unknown[]) => json({ items, total: items.length, page: 1, size: 20 });

// 2026년 12월 22일에 화면을 연다
async function open(page: Page, path: string, handlers: ApiHandlers = {}) {
  await page.clock.setFixedTime('2026-12-22T03:00:00Z');
  await mockApi(page, {
    'POST /auth/refresh': json({ accessToken: ACCESS_TOKEN }),
    'GET /company/billing-settings': json({
      prorationMethod: 'DAILY',
      paymentDueMonth: 'NEXT_MONTH',
      saleVatIncluded: false,
    }),
    'GET /company/bank-accounts': json([
      { id: 'account-1', bankName: '국민은행', accountNumber: '123-45', alias: null, isPrimary: true, isActive: true },
    ]),
    'GET /partners': listOf([{ id: 'partner-1', name: '서윤치과' }]),
    'GET /sales/sellables': listOf([TONER, PRINTER]),
    'GET /sales/sale-1': json(DETAIL),
    ...handlers,
  });
  await page.goto(path);
}

async function pick(page: Page, label: string, name: RegExp | string) {
  await page.getByLabel(label).press('Enter');
  await page.getByRole('button', { name }).click();
}

test('판매 목록을 상태와 검색어로 찾고 상세로 간다', async ({ page }) => {
  const queries: URLSearchParams[] = [];
  await open(page, '/', {
    'GET /sales': (route: Route) => {
      queries.push(new URL(route.request().url()).searchParams);
      return listOf([
        { ...SALE, firstItemName: '토너 A', itemCount: 2 },
        {
          ...SALE,
          id: 'sale-2',
          saleNo: 'SL-000002',
          status: 'WAITING',
          partner: null,
          paidAmount: 616000,
          firstItemName: '복합기 X',
          itemCount: 1,
        },
      ])(route);
    },
  });
  await page.getByRole('link', { name: '판매', exact: true }).click();
  await expect(page.getByRole('row', { name: /SL-000001/ })).toContainText(
    '2026-12-22서윤치과토너 A 외 1건616,000원616,000원출고 완료',
  );
  await expect(page.getByRole('row', { name: /SL-000002/ })).toContainText('거래처 없음복합기 X616,000원—출고 전');

  await page.getByLabel('상태').selectOption('출고 전');
  await expect.poll(() => queries.at(-1)?.get('status')).toBe('WAITING');
  await page.getByLabel('판매 검색').fill('토너');
  await page.getByRole('main').getByRole('button', { name: '검색', exact: true }).click();
  await expect.poll(() => queries.at(-1)?.get('q')).toBe('토너');
  await page.getByRole('link', { name: 'SL-000001' }).click();
  await expect(page).toHaveURL('/sales/sale-1');
});

test('소모품과 장비를 담아 판매하고, 부가세를 더한 금액을 미리 본다', async ({ page }) => {
  let body: unknown;
  await open(page, '/sales/new', {
    'POST /sales': (route: Route) => {
      body = route.request().postDataJSON();
      return json(DETAIL, 201)(route);
    },
  });
  await pick(page, '거래처', '서윤치과');
  await pick(page, '품목·장비 추가', /토너 A/);
  await pick(page, '품목·장비 추가', /AS-000001/);
  const toner = page.getByRole('group', { name: '토너 A' });
  const printer = page.getByRole('group', { name: 'AS-000001' });
  await expect(toner.getByLabel('단가 (원)')).toHaveValue('30,000');
  await expect(printer).toContainText('1대');
  await toner.getByLabel(/수량/).fill('2');
  await printer.getByLabel('단가 (원)').fill('500000');
  await expect(page.getByRole('status')).toHaveText('공급가액 560,000원 + 부가세 56,000원 = 합계 616,000원');
  await page.getByRole('button', { name: '저장' }).click();
  await expect(page).toHaveURL('/sales/sale-1');
  expect(body).toEqual({
    partnerId: 'partner-1',
    soldOn: '2026-12-22',
    shipLater: false,
    memo: null,
    items: [
      { productId: 'product-1', quantity: 2, unitPrice: 30000 },
      { assetId: 'asset-1', quantity: 1, unitPrice: 500000 },
    ],
  });
});

test('빠진 칸과 모자란 재고를 알려 주고, 나중에 출고하면 재고보다 많이 팔 수 있다', async ({ page }) => {
  const bodies: unknown[] = [];
  await open(page, '/sales/new', {
    'POST /sales': (route: Route) => {
      bodies.push(route.request().postDataJSON());
      return json({ message: '판매할 수 없는 품목입니다' }, 409)(route);
    },
  });
  const save = page.getByRole('button', { name: '저장' });
  await save.click();
  await expect(page.getByText('거래처를 고르세요')).toBeVisible();
  await expect(page.getByText('품목이나 장비를 하나 이상 담으세요')).toBeVisible();

  await pick(page, '거래처', '서윤치과');
  await pick(page, '품목·장비 추가', /토너 A/);
  await page.getByLabel(/수량/).fill('6');
  await page.getByLabel('단가 (원)').fill('');
  await save.click();
  await expect(page.getByText('재고가 5박스뿐이에요')).toBeVisible();
  await expect(page.getByText('단가를 입력하세요. 무상이면 0')).toBeVisible();
  expect(bodies).toEqual([]);

  await page.getByLabel('단가 (원)').fill('0');
  await page.getByText('나중에 출고할게요').click();
  await save.click();
  await expect(page.getByRole('alert')).toHaveText('판매할 수 없는 품목입니다');
  expect(bodies).toMatchObject([{ shipLater: true, items: [{ quantity: 6, unitPrice: 0 }] }]);
});

test('바로 받은 돈은 결제 수단과 계좌를 함께 저장한다', async ({ page }) => {
  let body: unknown;
  await open(page, '/sales/new', {
    'POST /sales': (route: Route) => {
      body = route.request().postDataJSON();
      return json(DETAIL, 201)(route);
    },
  });
  await pick(page, '거래처', '서윤치과');
  await pick(page, '품목·장비 추가', /토너 A/);
  await page.getByText('돈을 바로 받았어요').click();
  await expect(page.getByLabel('받은 계좌')).toHaveValue('account-1');
  await page.getByRole('button', { name: '저장' }).click();
  await expect(page).toHaveURL('/sales/sale-1');
  expect(body).toMatchObject({ partnerId: 'partner-1', paymentMethod: 'BANK_TRANSFER', bankAccountId: 'account-1' });
});

test('거래처 없이 팔면 돈을 바로 받은 것으로 저장한다', async ({ page }) => {
  let body: Record<string, unknown> = {};
  await open(page, '/sales/new', {
    'POST /sales': (route: Route) => {
      body = route.request().postDataJSON() as Record<string, unknown>;
      return json(DETAIL, 201)(route);
    },
  });
  await page.getByRole('button', { name: '거래처 없이 팔기' }).click();
  await expect(page.getByRole('checkbox', { name: '돈을 바로 받았어요' })).toBeChecked();
  await expect(page.getByRole('checkbox', { name: '돈을 바로 받았어요' })).toBeDisabled();
  await expect(page.getByLabel('받은 계좌')).toHaveCount(0);
  await page.getByLabel('결제 수단').selectOption('현금');
  await pick(page, '품목·장비 추가', /토너 A/);
  await page.getByRole('button', { name: '저장' }).click();
  await expect(page).toHaveURL('/sales/sale-1');
  expect(body).toMatchObject({ partnerId: null, paymentMethod: 'CASH' });
  expect(body).not.toHaveProperty('bankAccountId');
});

test('출고 전인 판매를 출고 처리한다', async ({ page }) => {
  let body: unknown;
  await open(page, '/sales/sale-1', {
    'GET /sales/sale-1': (route: Route) =>
      json(body ? DETAIL : { ...DETAIL, status: 'WAITING', shippedOn: null, soldOn: '2026-12-20T00:00:00.000Z' })(
        route,
      ),
    'POST /sales/sale-1/ship': (route: Route) => {
      body = route.request().postDataJSON();
      return json(DETAIL)(route);
    },
  });
  const form = page.getByRole('form', { name: '출고 처리' });
  await form.getByLabel('출고일').fill('2026-12-19');
  await form.getByRole('button', { name: '출고 처리' }).click();
  await expect(form.getByText('판매일부터 오늘까지의 날짜를 넣으세요')).toBeVisible();
  expect(body).toBeUndefined();
  await form.getByLabel('출고일').fill('2026-12-21');
  await form.getByRole('button', { name: '출고 처리' }).click();
  await expect(form).toHaveCount(0);
  await expect(page.getByText('출고 완료')).toBeVisible();
  expect(body).toEqual({ shippedOn: '2026-12-21' });
});

test('재고가 모자라 출고하지 못하면 이유를 보여 준다', async ({ page }) => {
  await open(page, '/sales/sale-1', {
    'GET /sales/sale-1': json({ ...DETAIL, status: 'WAITING', shippedOn: null }),
    'POST /sales/sale-1/ship': json({ message: '토너 A: 재고가 부족합니다 (지금 1개)' }, 400),
  });
  await page.getByRole('button', { name: '출고 처리' }).click();
  await expect(page.getByRole('alert')).toHaveText('토너 A: 재고가 부족합니다 (지금 1개)');
  await expect(page.getByRole('form', { name: '출고 처리' })).toBeVisible();
});

test('받을 돈이 있으면 입금 기록으로 가고, 매니저는 판매를 취소한다', async ({ page }) => {
  let tries = 0;
  await open(page, '/sales/sale-1', {
    'GET /sales/sale-1': (route: Route) =>
      json(
        tries < 2
          ? DETAIL
          : {
              ...DETAIL,
              status: 'CANCELED',
              canceledAt: '2026-12-22T04:00:00.000Z',
              canceledByMember: { id: 'member-2', user: { name: '홍길동' } },
            },
      )(route),
    'POST /sales/sale-1/cancel': (route: Route) => {
      tries += 1;
      return tries === 1
        ? json({ message: '입금이 기록된 판매입니다. 입금을 먼저 취소하세요' }, 409)(route)
        : json({})(route);
    },
  });
  await expect(page.getByRole('link', { name: '입금 기록' })).toHaveAttribute(
    'href',
    '/payments/new?partnerId=partner-1',
  );
  await expect(page.getByRole('link', { name: 'AS-000001' })).toHaveAttribute('href', '/assets/asset-1');
  const cancel = page.getByRole('button', { name: '판매 취소' });
  page.once('dialog', (dialog) => void dialog.dismiss());
  await cancel.click();
  expect(tries).toBe(0);
  page.on('dialog', (dialog) => void dialog.accept());
  await cancel.click();
  await expect(page.getByRole('alert')).toHaveText('입금이 기록된 판매입니다. 입금을 먼저 취소하세요');
  await cancel.click();
  await expect(cancel).toHaveCount(0);
  await expect(page.getByRole('link', { name: '입금 기록' })).toHaveCount(0);
  await expect(page.getByText(/2026\. 12\. 22\..*홍길동/)).toBeVisible();
});

test('직원에게는 판매 취소가 보이지 않는다', async ({ page }) => {
  await open(page, '/sales/sale-1', {
    'GET /auth/me': json({ ...ME, memberships: [{ ...ME.memberships[0], role: 'STAFF' }] }),
  });
  await expect(page.getByRole('heading', { name: '판매 SL-000001' })).toBeVisible();
  await expect(page.getByRole('button', { name: '판매 취소' })).toHaveCount(0);
});
