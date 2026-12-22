import { expect, test, type Page } from '@playwright/test';

import { ACCESS_TOKEN, json, ME, mockApi } from './mockApi.ts';

const loginDialog = (page: Page) => page.getByRole('dialog');

async function submitLogin(page: Page, email: string, password: string) {
  const dialog = loginDialog(page);
  await dialog.getByLabel('이메일').fill(email);
  await dialog.getByLabel('비밀번호').fill(password);
  await dialog.getByRole('button', { name: '로그인', exact: true }).click();
}

test('이메일 로그인에 성공하면 프로필이 보인다', async ({ page }) => {
  let body: unknown;
  await mockApi(page, {
    'POST /auth/login': (route) => {
      body = route.request().postDataJSON();
      return route.fulfill({ json: { accessToken: ACCESS_TOKEN } });
    },
  });

  await page.goto('/');
  await page.getByRole('banner').getByRole('button', { name: '로그인' }).click();
  await submitLogin(page, ' admin@example.com ', 'password123');

  await expect(page.getByRole('button', { name: new RegExp(ME.name) })).toBeVisible();
  await expect(loginDialog(page)).toBeHidden();
  expect(body).toEqual({ email: 'admin@example.com', password: 'password123' });
});

test('로그인이 거부되면 이유가 보인다', async ({ page }) => {
  await mockApi(page, {
    'POST /auth/login': json({ message: '이메일 또는 비밀번호가 올바르지 않습니다' }, 401),
  });

  await page.goto('/');
  await page.getByRole('banner').getByRole('button', { name: '로그인' }).click();
  await submitLogin(page, 'admin@example.com', 'wrong-password');

  await expect(loginDialog(page).getByRole('alert')).toHaveText('이메일 또는 비밀번호가 올바르지 않습니다');
});

test('빈 칸으로 로그인하면 요청 없이 안내한다', async ({ page }) => {
  const calls = await mockApi(page);

  await page.goto('/');
  await page.getByRole('banner').getByRole('button', { name: '로그인' }).click();
  await loginDialog(page).getByRole('button', { name: '로그인', exact: true }).click();

  await expect(loginDialog(page).getByRole('alert')).toHaveText('이메일과 비밀번호를 입력하세요');
  expect(calls).not.toContain('POST /auth/login');
});

test('리프레시 쿠키가 있으면 새로고침해도 로그인이 유지된다', async ({ page }) => {
  await mockApi(page, { 'POST /auth/refresh': json({ accessToken: ACCESS_TOKEN }) });

  await page.goto('/');

  await expect(page.getByRole('button', { name: new RegExp(ME.name) })).toBeVisible();
});

test('로그아웃하면 로그인 버튼이 다시 보인다', async ({ page }) => {
  const calls = await mockApi(page, {
    'POST /auth/refresh': json({ accessToken: ACCESS_TOKEN }),
    'POST /auth/logout': (route) => route.fulfill({ status: 204 }),
  });

  await page.goto('/');
  await page.getByRole('button', { name: new RegExp(ME.name) }).click();
  await page.getByRole('menuitem', { name: '로그아웃' }).click();

  await expect(page.getByRole('banner').getByRole('button', { name: '로그인' })).toBeVisible();
  expect(calls).toContain('POST /auth/logout');
});

test('비로그인으로 설정 화면에 가면 로그인 후 돌아온다', async ({ page }) => {
  await mockApi(page, { 'POST /auth/login': json({ accessToken: ACCESS_TOKEN }) });

  await page.goto('/settings');
  await expect(page).toHaveURL('/');
  await submitLogin(page, 'admin@example.com', 'password123');

  await expect(page).toHaveURL('/settings');
  await expect(page.getByRole('heading', { name: '설정', exact: true })).toBeVisible();
});
