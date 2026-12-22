import { expect, test, type Route } from '@playwright/test';

import { ACCESS_TOKEN, json, ME, mockApi } from './mockApi.ts';

test('회사의 달 중간 계산 방식을 바꾼다', async ({ page }) => {
  let body: unknown;
  await mockApi(page, {
    'POST /auth/refresh': json({ accessToken: ACCESS_TOKEN }),
    'GET /auth/me/accounts': json([]),
    'GET /company/billing-settings': json({ prorationMethod: 'DAILY' }),
    'PATCH /company/billing-settings': (route: Route) => {
      body = route.request().postDataJSON();
      return json(body)(route);
    },
  });
  await page.goto('/settings');
  await expect(page.getByRole('radio', { name: '날짜로 나누기' })).toBeChecked();
  await expect(page.getByText('15일 치 45,000원')).toBeVisible();
  await page.getByText('한 달 치 받기', { exact: true }).click();
  await page.getByRole('button', { name: '저장' }).click();
  await expect(page.getByText('저장했어요')).toBeVisible();
  expect(body).toEqual({ prorationMethod: 'FULL_MONTH' });
});

test('직원에게는 청구 설정이 보이지 않는다', async ({ page }) => {
  await mockApi(page, {
    'POST /auth/refresh': json({ accessToken: ACCESS_TOKEN }),
    'GET /auth/me': json({ ...ME, memberships: [{ ...ME.memberships[0], role: 'STAFF' }] }),
    'GET /auth/me/accounts': json([]),
  });
  await page.goto('/settings');
  await expect(page.getByRole('heading', { name: '설정', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: '청구 설정' })).toHaveCount(0);
});
