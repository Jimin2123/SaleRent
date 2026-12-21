import { expect, test } from '@playwright/test';

import { ACCESS_TOKEN, API_URL, json, ME, mockApi } from './mockApi.ts';

test('소셜 버튼을 누르면 api의 소셜 로그인 주소로 이동한다', async ({ page }) => {
  await mockApi(page, {
    'GET /auth/social/google': (route) => route.fulfill({ contentType: 'text/html', body: '제공자 로그인' }),
  });

  await page.goto('/');
  await page.getByRole('banner').getByRole('button', { name: '로그인' }).click();
  await page.getByRole('button', { name: 'Google로 로그인' }).click();

  await expect(page).toHaveURL(`${API_URL}/auth/social/google`);
});

test('콜백 코드를 토큰으로 바꾸고 로그인한다', async ({ page }) => {
  let body: unknown;
  await mockApi(page, {
    'POST /auth/social/exchange': (route) => {
      body = route.request().postDataJSON();
      return route.fulfill({ json: { accessToken: ACCESS_TOKEN } });
    },
  });

  await page.goto('/auth/social/callback?code=one-time-code');

  await expect(page).toHaveURL('/');
  await expect(page.getByRole('button', { name: new RegExp(ME.name) })).toBeVisible();
  expect(body).toEqual({ code: 'one-time-code' });
});

test('콜백에 코드가 없으면 로그인 모달에 실패 이유가 보인다', async ({ page }) => {
  await mockApi(page);

  await page.goto('/auth/social/callback');

  await expect(page).toHaveURL('/');
  await expect(page.getByRole('dialog').getByRole('alert')).toHaveText('소셜 로그인에 실패했습니다. 다시 시도하세요');
});

test('코드 교환이 실패하면 로그인 모달에 실패 이유가 보인다', async ({ page }) => {
  await mockApi(page, { 'POST /auth/social/exchange': json({ message: 'Unauthorized' }, 401) });

  await page.goto('/auth/social/callback?code=used-code');

  await expect(page.getByRole('dialog').getByRole('alert')).toHaveText('소셜 로그인에 실패했습니다. 다시 시도하세요');
});

const loginErrors = [
  ['email_exists', '이미 가입된 이메일입니다. 원래 방법으로 로그인하세요'],
  ['account_unavailable', '로그인할 수 없는 계정입니다'],
  ['unknown_code', '소셜 로그인에 실패했습니다. 다시 시도하세요'],
] as const;

for (const [code, message] of loginErrors) {
  test(`소셜 로그인 실패(${code})로 돌아오면 이유가 보인다`, async ({ page }) => {
    await mockApi(page);

    await page.goto(`/login?error=${code}`);

    await expect(page).toHaveURL('/');
    await expect(page.getByRole('dialog').getByRole('alert')).toHaveText(message);
  });
}
