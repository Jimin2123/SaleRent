import { expect, test, type Page, type Route } from '@playwright/test';

import { ACCESS_TOKEN, json, ME, mockApi, type ApiHandlers } from './mockApi.ts';

const RECEIVABLE = {
  partner: { id: 'partner-1', name: '서윤치과' },
  invoiceCount: 2,
  saleCount: 0,
  serviceRequestCount: 0,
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
      invoiceCount: 0,
      saleCount: 1,
      serviceRequestCount: 3,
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

const INVOICE = { totalAmount: 100000, paidAmount: 0, unpaidAmount: 100000, isOverdue: false };
const DETAIL = {
  partner: RECEIVABLE.partner,
  unpaidAmount: 200000,
  overdueAmount: 100000,
  unusedAmount: 0,
  invoices: [
    { ...INVOICE, id: 'inv-10', month: '2026-10-01T00:00:00.000Z', dueDate: '2026-11-10', isOverdue: true },
    { ...INVOICE, id: 'inv-11', month: '2026-11-01T00:00:00.000Z', dueDate: '2027-01-10' },
  ],
  sales: [],
  serviceRequests: [],
};
const SALE = {
  ...INVOICE,
  id: 'sale-1',
  saleNo: 'SL-000001',
  soldOn: '2026-12-01',
  dueDate: '2026-12-10',
  totalAmount: 30000,
  unpaidAmount: 30000,
};
const ACCOUNT = {
  id: 'account-1',
  bankName: '국민은행',
  accountNumber: '123-45',
  accountHolder: '렌탈회사',
  alias: '렌탈료 전용',
  isPrimary: true,
  isActive: true,
};

const PAYMENT = {
  id: 'pay-1',
  receivedOn: '2026-12-05T00:00:00.000Z',
  amount: 150000,
  method: 'BANK_TRANSFER',
  memo: '대표 이름으로 입금',
  canceledAt: null,
  partner: RECEIVABLE.partner,
  bankAccount: { id: 'account-1', bankName: '국민은행', accountNumber: '123-45', alias: null },
  actorMember: { id: 'member-1', user: { name: '이직원' } },
  canceledByMember: null,
  allocations: [
    { invoiceId: 'inv-10', month: '2026-10-01T00:00:00.000Z', saleId: null, serviceRequestId: null, amount: 100000 },
  ] as Record<string, unknown>[],
  unusedAmount: 50000,
};
const CANCELED = {
  ...PAYMENT,
  canceledAt: '2026-12-20T03:00:00.000Z',
  canceledByMember: { id: 'member-2', user: { name: '홍길동' } },
  allocations: [],
  unusedAmount: 0,
};
const paymentsOf = (items: unknown[]) => json({ items, total: items.length, page: 1, size: 50 });

// 2026년 12월 22일에 화면을 연다
async function open(page: Page, path: string, handlers: ApiHandlers = {}) {
  await page.clock.setFixedTime('2026-12-22T03:00:00Z');
  await mockApi(page, {
    'POST /auth/refresh': json({ accessToken: ACCESS_TOKEN }),
    'GET /receivables': json(RECEIVABLES),
    'GET /receivables/partner-1': json(DETAIL),
    'GET /company/bank-accounts': json([
      ACCOUNT,
      { ...ACCOUNT, id: 'account-2', bankName: '신한은행', alias: null, isPrimary: false },
      { ...ACCOUNT, id: 'account-3', bankName: '우체국', isPrimary: false, isActive: false },
    ]),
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
  await expect(page.getByRole('row', { name: /서윤치과/ })).toContainText('2건——2026-12-10100,000원200,000원—');
  await expect(page.getByRole('row', { name: /한빛상사/ })).toContainText('—1건3건2027-01-10—50,000원20,000원');

  await page.getByLabel('결제 기한').selectOption('기한 지난 거래처');
  await expect.poll(() => queries.at(-1)?.get('status')).toBe('OVERDUE');
  await page.getByLabel('미수 검색').fill('서윤');
  await page.getByRole('main').getByRole('button', { name: '검색', exact: true }).click();
  await expect.poll(() => queries.at(-1)?.get('q')).toBe('서윤');
  await expect(page).toHaveURL(/status=OVERDUE&q=/);
});

test('금액을 넣으면 오래된 청구서부터 채워 보여 주고, 그대로 기록한다', async ({ page }) => {
  let body: unknown;
  await open(page, '/payments', {
    'POST /payments': (route: Route) => {
      body = route.request().postDataJSON();
      return json({}, 201)(route);
    },
  });
  await page.getByRole('link', { name: '서윤치과 입금 기록' }).click();
  await expect(page).toHaveURL('/payments/new?partnerId=partner-1');
  await expect(page.getByText('받을 돈 200,000원')).toBeVisible();
  await expect(page.getByLabel('받은 날')).toHaveValue('2026-12-22');
  await expect(page.getByLabel('받은 계좌')).toHaveValue('account-1');
  await expect(page.getByLabel('받은 계좌').getByRole('option')).toHaveCount(3);

  await page.getByLabel('금액 (원)').fill('150,000');
  await expect(page.getByLabel('2026년 10월에 쓸 금액')).toHaveValue('100,000');
  await expect(page.getByLabel('2026년 11월에 쓸 금액')).toHaveValue('50,000');
  await expect(page.getByRole('status')).toHaveText('쓰고 남는 입금액 0원');
  await expect(page.getByText('받을 돈 100,000원 · 저장하면 완납')).toBeVisible();
  await expect(page.getByText('받을 돈 100,000원 · 저장하면 50,000원 더 받아야 해요')).toBeVisible();
  await page.getByLabel('금액 (원)').fill('230000');
  await expect(page.getByRole('status')).toContainText('쓰고 남는 입금액 30,000원');
  await page.getByLabel('메모').fill('두 달 치');
  await page.getByRole('button', { name: '저장' }).click();
  await expect(page).toHaveURL('/payments?tab=history&month=2026-12');
  expect(body).toEqual({
    partnerId: 'partner-1',
    receivedOn: '2026-12-22',
    amount: 230000,
    method: 'BANK_TRANSFER',
    bankAccountId: 'account-1',
    memo: '두 달 치',
    allocations: [
      { invoiceId: 'inv-10', amount: 100000 },
      { invoiceId: 'inv-11', amount: 100000 },
    ],
  });
});

test('청구서마다 쓸 금액을 바꾸고, 넘치면 저장하지 않는다', async ({ page }) => {
  const bodies: Record<string, unknown>[] = [];
  await open(page, '/payments/new?partnerId=partner-1', {
    'POST /payments': (route: Route) => {
      bodies.push(route.request().postDataJSON() as Record<string, unknown>);
      return json({ message: '청구서의 남은 금액보다 많이 쓸 수 없습니다' }, 409)(route);
    },
  });
  const save = page.getByRole('button', { name: '저장' });
  await save.click();
  await expect(page.getByText('1 이상 정수로 입력하세요')).toBeVisible();

  await page.getByLabel('금액 (원)').fill('80000');
  await page.getByLabel('2026년 11월에 쓸 금액').fill('100001');
  await expect(page.getByText('100,000원까지 쓸 수 있어요')).toBeVisible();
  await page.getByLabel('2026년 11월에 쓸 금액').fill('30000');
  await expect(page.getByRole('alert')).toHaveText('받은 금액보다 30,000원 많이 썼어요');
  await save.click();
  expect(bodies).toEqual([]);

  await page.getByLabel('2026년 10월에 쓸 금액').fill('');
  await expect(page.getByRole('status')).toContainText('쓰고 남는 입금액 50,000원');
  await page.getByLabel('결제 수단').selectOption('현금');
  await expect(page.getByLabel('받은 계좌')).toHaveValue('');
  await save.click();
  await expect(page.getByRole('alert')).toHaveText('청구서의 남은 금액보다 많이 쓸 수 없습니다');
  expect(bodies).toMatchObject([
    { method: 'CASH', bankAccountId: null, allocations: [{ invoiceId: 'inv-11', amount: 30000 }] },
  ]);
  await expect(page.getByLabel('금액 (원)')).toHaveValue('80,000');

  await page.getByRole('button', { name: '기한이 빠른 순으로 다시 채우기' }).click();
  await expect(page.getByLabel('2026년 10월에 쓸 금액')).toHaveValue('80,000');
});

test('청구서와 판매를 결제 기한이 빠른 것부터 함께 채운다', async ({ page }) => {
  let body: unknown;
  await open(page, '/payments/new?partnerId=partner-1', {
    'GET /receivables/partner-1': json({ ...DETAIL, unpaidAmount: 230000, sales: [SALE] }),
    'POST /payments': (route: Route) => {
      body = route.request().postDataJSON();
      return json({}, 201)(route);
    },
  });
  await page.getByLabel('금액 (원)').fill('150000');
  await expect(page.getByLabel('2026년 10월에 쓸 금액')).toHaveValue('100,000');
  await expect(page.getByLabel('판매 SL-000001에 쓸 금액')).toHaveValue('30,000');
  await expect(page.getByLabel('2026년 11월에 쓸 금액')).toHaveValue('20,000');
  await page.getByRole('button', { name: '저장' }).click();
  await expect(page).toHaveURL(/tab=history/);
  expect(body).toMatchObject({
    allocations: [
      { invoiceId: 'inv-10', amount: 100000 },
      { saleId: 'sale-1', amount: 30000 },
      { invoiceId: 'inv-11', amount: 20000 },
    ],
  });
});

test('판매에 쓴 입금은 판매번호로 보이고, 다른 곳으로 옮길 수 있다', async ({ page }) => {
  let body: unknown;
  const allocations = [
    { invoiceId: null, month: null, saleId: 'sale-1', saleNo: 'SL-000001', serviceRequestId: null, amount: 30000 },
  ];
  await open(page, '/payments?tab=history', {
    'GET /payments': paymentsOf([{ ...PAYMENT, amount: 30000, unusedAmount: 0, allocations }]),
    'PUT /payments/pay-1/allocations': (route: Route) => {
      body = route.request().postDataJSON();
      return json(PAYMENT)(route);
    },
  });
  await expect(page.getByRole('row', { name: /서윤치과/ })).toContainText('판매 SL-000001 30,000원');
  await page.getByRole('button', { name: '서윤치과 30,000원 쓴 곳 바꾸기' }).click();
  const form = page.getByRole('form', { name: '쓴 곳 바꾸기' });
  await form.getByLabel('판매 SL-000001에 쓸 금액').fill('10000');
  await form.getByLabel('2026년 10월에 쓸 금액').fill('20000');
  await form.getByRole('button', { name: '저장' }).click();
  await expect(form).toHaveCount(0);
  expect(body).toEqual({
    allocations: [
      { saleId: 'sale-1', amount: 10000 },
      { invoiceId: 'inv-10', amount: 20000 },
    ],
  });
});

test('완료한 AS도 기한 순으로 함께 채우고, 입금 내역에서 다시 나눌 수 있다', async ({ page }) => {
  const service = {
    ...INVOICE,
    id: 'request-1',
    symptom: '종이가 자꾸 걸려요. 어제부터 두 번째 트레이만 그래요',
    closedAt: '2026-12-20T03:00:00.000Z',
    dueDate: '2026-12-10',
    totalAmount: 66000,
    unpaidAmount: 66000,
  };
  const label = 'AS 12월 20일 · 종이가 자꾸 걸려요. 어제부터 두 번…';
  let body: unknown;
  await open(page, '/payments/new?partnerId=partner-1', {
    'GET /receivables/partner-1': json({ ...DETAIL, sales: [SALE], serviceRequests: [service] }),
    'POST /payments': (route: Route) => {
      body = route.request().postDataJSON();
      return json(PAYMENT, 201)(route);
    },
    'GET /payments': paymentsOf([
      {
        ...PAYMENT,
        allocations: [
          {
            invoiceId: null,
            saleId: null,
            serviceRequestId: 'request-1',
            symptom: service.symptom,
            closedAt: service.closedAt,
            amount: 66000,
          },
        ],
        unusedAmount: 84000,
      },
    ]),
  });
  await page.getByLabel('금액 (원)').fill('150000');
  // 기한이 같은 판매 다음에 AS를 채운다
  await expect(page.getByLabel(`${label}에 쓸 금액`)).toHaveValue('20,000');
  await page.getByRole('button', { name: '저장' }).click();
  await expect(page).toHaveURL(/tab=history/);
  await expect
    .poll(() => body)
    .toMatchObject({
      allocations: [
        { invoiceId: 'inv-10', amount: 100000 },
        { saleId: 'sale-1', amount: 30000 },
        { serviceRequestId: 'request-1', amount: 20000 },
      ],
    });

  await expect(page.getByRole('row', { name: /서윤치과/ })).toContainText(`${label} 66,000원`);
});

test('거래처를 찾아 고르고, 받을 청구서가 없어도 기록할 수 있다', async ({ page }) => {
  await open(page, '/payments', {
    'GET /partners': json({ items: [{ id: 'partner-1', name: '서윤치과' }], total: 1 }),
    'GET /receivables/partner-1': json({ ...DETAIL, unpaidAmount: 0, invoices: [] }),
  });
  await page.getByRole('link', { name: '+ 입금 기록' }).click();
  await page.getByLabel('거래처').press('Enter');
  await page.getByRole('button', { name: '서윤치과' }).click();
  await expect(page.getByText('받을 돈이 없어요')).toBeVisible();
  await page.getByRole('button', { name: '거래처 바꾸기' }).click();
  await expect(page.getByLabel('거래처')).toBeVisible();
});

test('달마다 입금 내역을 보고, 잘못 기록한 입금을 취소한다', async ({ page }) => {
  let canceled = false;
  const queries: URLSearchParams[] = [];
  await open(page, '/payments', {
    'GET /payments': (route: Route) => {
      queries.push(new URL(route.request().url()).searchParams);
      return paymentsOf([canceled ? CANCELED : PAYMENT])(route);
    },
    'POST /payments/pay-1/cancel': (route: Route) => {
      canceled = true;
      return json(CANCELED)(route);
    },
  });
  await page.getByRole('tab', { name: '입금 내역' }).click();
  const row = page.getByRole('row', { name: /서윤치과/ });
  await expect(row).toContainText('2026-12-05');
  await expect(row).toContainText('계좌이체국민은행 123-452026년 10월 100,000원남은 돈 50,000원이직원');

  page.once('dialog', (dialog) => void dialog.dismiss());
  await row.getByRole('button', { name: '서윤치과 150,000원 입금 취소' }).click();
  expect(canceled).toBe(false);
  page.once('dialog', (dialog) => void dialog.accept());
  await row.getByRole('button', { name: '서윤치과 150,000원 입금 취소' }).click();
  await expect(row).toContainText('2026. 12. 20. 홍길동 취소');
  await expect(row.getByRole('button')).toHaveCount(0);

  await page.getByRole('button', { name: '이전 달' }).click();
  await expect.poll(() => queries.at(-1)?.get('month')).toBe('2026-11');
  await expect(page).toHaveURL('/payments?tab=history&month=2026-11');
});

test('직원에게는 입금 취소가 보이지 않는다', async ({ page }) => {
  await open(page, '/payments?tab=history', {
    'GET /auth/me': json({ ...ME, memberships: [{ ...ME.memberships[0], role: 'STAFF' }] }),
    'GET /payments': paymentsOf([PAYMENT]),
  });
  await expect(page.getByRole('row', { name: /서윤치과/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /입금 취소/ })).toHaveCount(0);
});

test('남은 돈을 다른 청구서에 쓴다', async ({ page }) => {
  let body: unknown;
  await open(page, '/payments?tab=history', {
    'GET /payments': paymentsOf([PAYMENT]),
    // 10월은 이 입금으로 다 받아 미수 목록에 없다
    'GET /receivables/partner-1': json({ ...DETAIL, invoices: [DETAIL.invoices[1]] }),
    'PUT /payments/pay-1/allocations': (route: Route) => {
      body = route.request().postDataJSON();
      return json(PAYMENT)(route);
    },
  });
  await page.getByRole('button', { name: '서윤치과 150,000원 쓴 곳 바꾸기' }).click();
  const form = page.getByRole('form', { name: '쓴 곳 바꾸기' });
  await expect(form.getByLabel('2026년 10월에 쓸 금액')).toHaveValue('100,000');
  await expect(form.getByRole('status')).toContainText('쓰고 남는 입금액 50,000원');
  await form.getByLabel('2026년 10월에 쓸 금액').fill('100001');
  await expect(form.getByText('100,000원까지 쓸 수 있어요')).toBeVisible();
  await form.getByLabel('2026년 10월에 쓸 금액').fill('90000');
  await form.getByLabel('2026년 11월에 쓸 금액').fill('60000');
  await expect(form.getByRole('status')).toHaveText('쓰고 남는 입금액 0원');
  await form.getByRole('button', { name: '저장' }).click();
  await expect(form).toHaveCount(0);
  expect(body).toEqual({
    allocations: [
      { invoiceId: 'inv-10', amount: 90000 },
      { invoiceId: 'inv-11', amount: 60000 },
    ],
  });
});

test('금액 칸은 입력하는 대로 쉼표가 들어가고, 가운데를 고쳐도 커서가 그대로다', async ({ page }) => {
  await open(page, '/payments/new?partnerId=partner-1');
  const amount = page.getByLabel('금액 (원)');
  await amount.pressSequentially('1000');
  await expect(amount).toHaveValue('1,000');
  await amount.pressSequentially('00');
  await expect(amount).toHaveValue('100,000');

  await amount.press('Home');
  await amount.press('ArrowRight');
  await amount.pressSequentially('55');
  await expect(amount).toHaveValue('15,500,000');
  await amount.press('Backspace');
  await amount.press('Backspace');
  await expect(amount).toHaveValue('100,000');

  await page.getByLabel('2026년 11월에 쓸 금액').fill('20000');
  await expect(page.getByLabel('2026년 11월에 쓸 금액')).toHaveValue('20,000');
  // 숫자가 아닌 글자는 지우지 않고 알려 준다
  await amount.fill('5만원');
  await page.getByRole('button', { name: '저장' }).click();
  await expect(amount).toHaveValue('5만원');
  await expect(page.getByText('1 이상 정수로 입력하세요')).toBeVisible();
});
