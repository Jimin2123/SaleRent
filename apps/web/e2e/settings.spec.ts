import { expect, test, type Route } from '@playwright/test';

import { ACCESS_TOKEN, json, ME, mockApi } from './mockApi.ts';

test('회사의 달 중간 계산 방식과 결제 기한, 판매 부가세를 바꾼다', async ({ page }) => {
  let body: unknown;
  await mockApi(page, {
    'POST /auth/refresh': json({ accessToken: ACCESS_TOKEN }),
    'GET /auth/me/accounts': json([]),
    'GET /company/billing-settings': json({
      prorationMethod: 'DAILY',
      paymentDueMonth: 'NEXT_MONTH',
      saleVatIncluded: false,
    }),
    'PATCH /company/billing-settings': (route: Route) => {
      body = route.request().postDataJSON();
      return json(body)(route);
    },
  });
  await page.goto('/settings');
  await expect(page.getByRole('radio', { name: '날짜로 나누기' })).toBeChecked();
  await expect(page.getByText('15일 치 45,000원')).toBeVisible();
  await page.getByText('한 달 치 받기', { exact: true }).click();
  await expect(page.getByRole('radio', { name: '다음 달' })).toBeChecked();
  await expect(page.getByText('12월 10일까지예요')).toBeVisible();
  await page.getByText('청구하는 달', { exact: true }).click();
  await expect(page.getByText('11월 10일까지예요')).toBeVisible();
  await expect(page.getByRole('radio', { name: '부가세 별도' })).toBeChecked();
  await expect(page.getByText('받을 돈은 11,000원')).toBeVisible();
  await page.getByText('부가세 포함', { exact: true }).click();
  await expect(page.getByText('받을 돈은 10,000원')).toBeVisible();
  await page.getByRole('form', { name: '청구 설정' }).getByRole('button', { name: '저장' }).click();
  await expect(page.getByText('저장했어요')).toBeVisible();
  expect(body).toEqual({ prorationMethod: 'FULL_MONTH', paymentDueMonth: 'SAME_MONTH', saleVatIncluded: true });
});

test('회사의 기본 점검 주기를 바꾸고, 점검하지 않게도 한다', async ({ page }) => {
  const bodies: unknown[] = [];
  await mockApi(page, {
    'POST /auth/refresh': json({ accessToken: ACCESS_TOKEN }),
    'GET /auth/me/accounts': json([]),
    'GET /company/inspection-settings': json({ inspectionMonths: 3 }),
    'PATCH /company/inspection-settings': (route: Route) => {
      bodies.push(route.request().postDataJSON());
      return json({})(route);
    },
  });
  await page.goto('/settings');
  const form = page.getByRole('form', { name: '정기점검 설정' });
  const months = form.getByLabel('정기점검 주기');
  await expect(months).toHaveValue('3');
  await expect(months.getByRole('option')).toHaveText([
    '점검 안 함',
    '매월',
    '격월 (2개월마다)',
    '분기 (3개월마다)',
    '반기 (6개월마다)',
    '매년',
  ]);
  await months.selectOption('반기 (6개월마다)');
  await form.getByRole('button', { name: '저장' }).click();
  await expect(form.getByRole('status')).toHaveText('저장했어요');
  await months.selectOption('점검 안 함');
  await form.getByRole('button', { name: '저장' }).click();
  await expect.poll(() => bodies).toEqual([{ inspectionMonths: 6 }, { inspectionMonths: null }]);
});

test('직원에게는 청구와 정기점검 설정이 보이지 않는다', async ({ page }) => {
  await mockApi(page, {
    'POST /auth/refresh': json({ accessToken: ACCESS_TOKEN }),
    'GET /auth/me': json({ ...ME, memberships: [{ ...ME.memberships[0], role: 'STAFF' }] }),
    'GET /auth/me/accounts': json([]),
  });
  await page.goto('/settings');
  await expect(page.getByRole('heading', { name: '설정', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: '청구 설정' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: '정기점검' })).toHaveCount(0);
});
