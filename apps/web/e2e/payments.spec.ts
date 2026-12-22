import { expect, test, type Page, type Route } from '@playwright/test';

import { ACCESS_TOKEN, json, mockApi, type ApiHandlers } from './mockApi.ts';

const RECEIVABLE = {
  partner: { id: 'partner-1', name: '서윤치과' },
  invoiceCount: 2,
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
      invoiceCount: 1,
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
  await expect(page.getByRole('row', { name: /서윤치과/ })).toContainText('2건2026-12-10100,000원200,000원—');
  await expect(page.getByRole('row', { name: /한빛상사/ })).toContainText('1건2027-01-10—50,000원20,000원');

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
  await expect(page.getByRole('status')).toHaveText('남는 돈 0원');
  await page.getByLabel('금액 (원)').fill('230000');
  await expect(page.getByRole('status')).toContainText('남는 돈 30,000원');
  await page.getByLabel('메모').fill('두 달 치');
  await page.getByRole('button', { name: '저장' }).click();
  await expect(page).toHaveURL('/payments');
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
  await expect(page.getByRole('status')).toContainText('남는 돈 50,000원');
  await page.getByLabel('결제 수단').selectOption('현금');
  await expect(page.getByLabel('받은 계좌')).toHaveValue('');
  await save.click();
  await expect(page.getByRole('alert')).toHaveText('청구서의 남은 금액보다 많이 쓸 수 없습니다');
  expect(bodies).toMatchObject([
    { method: 'CASH', bankAccountId: null, allocations: [{ invoiceId: 'inv-11', amount: 30000 }] },
  ]);
  await expect(page.getByLabel('금액 (원)')).toHaveValue('80000');

  await page.getByRole('button', { name: '오래된 순으로 다시 채우기' }).click();
  await expect(page.getByLabel('2026년 10월에 쓸 금액')).toHaveValue('80,000');
});

test('거래처를 찾아 고르고, 받을 청구서가 없어도 기록할 수 있다', async ({ page }) => {
  await open(page, '/payments', {
    'GET /partners': json({ items: [{ id: 'partner-1', name: '서윤치과' }], total: 1 }),
    'GET /receivables/partner-1': json({ ...DETAIL, unpaidAmount: 0, invoices: [] }),
  });
  await page.getByRole('link', { name: '+ 입금 기록' }).click();
  await page.getByLabel('거래처').press('Enter');
  await page.getByRole('button', { name: '서윤치과' }).click();
  await expect(page.getByText('받을 청구서가 없어요')).toBeVisible();
  await page.getByRole('button', { name: '거래처 바꾸기' }).click();
  await expect(page.getByLabel('거래처')).toBeVisible();
});
