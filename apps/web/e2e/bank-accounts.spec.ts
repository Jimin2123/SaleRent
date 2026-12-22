import { expect, test, type Page, type Route } from '@playwright/test';

import { ACCESS_TOKEN, json, ME, mockApi, type ApiHandlers } from './mockApi.ts';

const KOOKMIN = {
  id: 'a1',
  bankName: '국민은행',
  accountNumber: '123-45-678901',
  accountHolder: '렌탈회사',
  alias: '렌탈료 전용',
  isPrimary: true,
  isActive: true,
};
const SHINHAN = {
  ...KOOKMIN,
  id: 'a2',
  bankName: '신한은행',
  accountNumber: '110-222-333444',
  alias: null,
  isPrimary: false,
};
const STOPPED = { ...SHINHAN, id: 'a3', bankName: '우체국', accountNumber: '900-1', isActive: false };

async function openSettings(page: Page, handlers: ApiHandlers = {}) {
  await mockApi(page, {
    'POST /auth/refresh': json({ accessToken: ACCESS_TOKEN }),
    'GET /auth/me/accounts': json([]),
    'GET /company/billing-settings': json({ prorationMethod: 'DAILY' }),
    'GET /company/inspection-settings': json({ inspectionMonths: null }),
    'GET /company/bank-accounts': json([KOOKMIN, SHINHAN, STOPPED]),
    ...handlers,
  });
  await page.goto('/settings');
}

// 보낸 내용을 모아 두고 성공으로 답한다
const record = (bodies: unknown[]) => (route: Route) => {
  bodies.push(route.request().postDataJSON());
  return json({})(route);
};

test('계좌를 추가하면 목록에 보인다', async ({ page }) => {
  const saved: object[] = [];
  await openSettings(page, {
    'GET /company/bank-accounts': (route) => json(saved)(route),
    'POST /company/bank-accounts': (route) => {
      const body = route.request().postDataJSON() as object;
      saved.push({ ...KOOKMIN, ...body });
      return json(body, 201)(route);
    },
  });
  await expect(page.getByText('거래처에게 돈을 받는 계좌를 등록해 두세요')).toBeVisible();
  await page.getByRole('button', { name: '+ 계좌 추가' }).click();
  const form = page.getByRole('form', { name: '계좌 추가' });
  await form.getByLabel('은행').fill('산림조합');
  await form.getByLabel('계좌번호').fill('12-34');
  await form.getByLabel('예금주').fill('렌탈회사');
  await form.getByRole('button', { name: '저장' }).click();
  await expect(page.getByRole('row', { name: /산림조합.*12-34.*렌탈회사/ })).toBeVisible();
  await expect(form).toHaveCount(0);
  expect(saved).toEqual([{ ...KOOKMIN, bankName: '산림조합', accountNumber: '12-34', alias: null }]);
});

test('빈 칸과 잘못된 계좌번호는 보내지 않고 칸 아래에 알려 준다', async ({ page }) => {
  const bodies: unknown[] = [];
  await openSettings(page, { 'POST /company/bank-accounts': record(bodies) });
  await page.getByRole('button', { name: '+ 계좌 추가' }).click();
  const form = page.getByRole('form', { name: '계좌 추가' });
  await form.getByLabel('계좌번호').fill('123 가나');
  await form.getByRole('button', { name: '저장' }).click();
  await expect(form.getByText('은행을 고르거나 입력하세요')).toBeVisible();
  await expect(form.getByText('숫자와 하이픈(-)만 입력하세요')).toBeVisible();
  await expect(form.getByText('예금주를 입력하세요')).toBeVisible();
  expect(bodies).toEqual([]);
});

test('이미 등록한 계좌면 이유가 보이고 입력한 값이 남는다', async ({ page }) => {
  await openSettings(page, { 'PATCH /company/bank-accounts/a2': json({ message: '이미 등록한 계좌입니다' }, 409) });
  await page.getByRole('button', { name: '신한은행 110-222-333444 수정' }).click();
  const form = page.getByRole('form', { name: '계좌 수정' });
  await form.getByLabel('은행').fill('국민은행');
  await form.getByLabel('계좌번호').fill('12345678901');
  await form.getByRole('button', { name: '저장' }).click();
  await expect(page.getByRole('alert')).toHaveText('이미 등록한 계좌입니다');
  await expect(form.getByLabel('계좌번호')).toHaveValue('12345678901');
});

test('기본 계좌를 바꾸고, 사용 중지하고, 다시 사용한다', async ({ page }) => {
  const second: unknown[] = [];
  const stopped: unknown[] = [];
  await openSettings(page, {
    'PATCH /company/bank-accounts/a2': record(second),
    'PATCH /company/bank-accounts/a3': record(stopped),
  });
  await expect(page.getByRole('row', { name: /국민은행/ }).getByText('기본', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '국민은행 123-45-678901 기본으로' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '우체국 900-1 기본으로' })).toHaveCount(0);

  await page.getByRole('button', { name: '신한은행 110-222-333444 기본으로' }).click();
  await expect.poll(() => second).toEqual([{ isPrimary: true }]);
  await page.getByRole('button', { name: '신한은행 110-222-333444 사용 중지' }).click();
  await expect.poll(() => second).toEqual([{ isPrimary: true }, { isActive: false }]);
  await page.getByRole('button', { name: '우체국 900-1 다시 사용' }).click();
  await expect.poll(() => stopped).toEqual([{ isActive: true }]);
});

test('직원은 계좌를 볼 수만 있다', async ({ page }) => {
  await openSettings(page, {
    'GET /auth/me': json({ ...ME, memberships: [{ ...ME.memberships[0], role: 'STAFF' }] }),
  });
  await expect(page.getByRole('row', { name: /국민은행/ })).toBeVisible();
  await expect(page.getByRole('button', { name: '+ 계좌 추가' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /수정|사용 중지|기본으로/ })).toHaveCount(0);
});

test('재직 중인 회사가 없으면 입금 계좌가 보이지 않는다', async ({ page }) => {
  await openSettings(page, { 'GET /auth/me': json({ ...ME, memberships: [] }) });
  await expect(page.getByRole('heading', { name: '설정', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: '입금 계좌' })).toHaveCount(0);
});
