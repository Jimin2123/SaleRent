import { expect, test } from '@playwright/test';

import { ACCESS_TOKEN, json, ME, mockApi } from './mockApi.ts';

test('로그인하면 이후 요청에 현재 회사 id를 붙인다', async ({ page }) => {
  let companyHeader: string | undefined;
  await mockApi(page, {
    'POST /auth/refresh': json({ accessToken: ACCESS_TOKEN }),
    'POST /auth/logout': (route) => {
      companyHeader = route.request().headers()['x-company-id'];
      return route.fulfill({ status: 204 });
    },
  });

  await page.goto('/');
  await page.getByRole('button', { name: new RegExp(ME.name) }).click();
  await page.getByRole('menuitem', { name: '로그아웃' }).click();

  await expect(page.getByRole('banner').getByRole('button', { name: '로그인' })).toBeVisible();
  expect(companyHeader).toBe(ME.memberships[0].company.id);
});

test('로그인 전 요청에는 회사 id를 붙이지 않는다', async ({ page }) => {
  let companyHeader: string | undefined = 'not-called';
  await mockApi(page, {
    'POST /auth/refresh': (route) => {
      companyHeader = route.request().headers()['x-company-id'];
      return route.fulfill({ status: 401, json: { message: 'Unauthorized' } });
    },
  });

  await page.goto('/');

  await expect(page.getByRole('banner').getByRole('button', { name: '로그인' })).toBeVisible();
  expect(companyHeader).toBeUndefined();
});

test('소속 회사가 여럿이면 프로필 메뉴에서 회사를 바꾸고, 새로고침해도 유지한다', async ({ page }) => {
  const headers: (string | undefined)[] = [];
  const me = {
    ...ME,
    memberships: [ME.memberships[0], { company: { id: 'company-2', name: '한빛렌탈' }, role: 'STAFF' }],
  };
  await mockApi(page, {
    'POST /auth/refresh': json({ accessToken: ACCESS_TOKEN }),
    'GET /auth/me': json(me),
    'GET /members': (route) => {
      headers.push(route.request().headers()['x-company-id']);
      return route.fulfill({ json: [] });
    },
  });

  await page.goto('/members');
  await expect.poll(() => headers.at(-1)).toBe('company-1');
  const profile = page.getByRole('button', { name: new RegExp(ME.name) });
  await expect(profile).toContainText('렌탈회사 · 대표');

  await profile.click();
  await expect(page.getByRole('menuitemradio', { name: /렌탈회사/ })).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('menuitemradio', { name: /한빛렌탈/ }).click();
  await expect(page).toHaveURL('/');
  await expect(profile).toContainText('한빛렌탈 · 직원');

  await page.getByRole('link', { name: '직원' }).click();
  await expect.poll(() => headers.at(-1)).toBe('company-2');

  await page.reload();
  await expect.poll(() => headers.at(-1)).toBe('company-2');
  await expect(profile).toContainText('한빛렌탈 · 직원');
});

test('소속이 하나면 회사 바꾸기를 보이지 않는다', async ({ page }) => {
  await mockApi(page, { 'POST /auth/refresh': json({ accessToken: ACCESS_TOKEN }) });
  await page.goto('/');
  await page.getByRole('button', { name: new RegExp(ME.name) }).click();
  await expect(page.getByRole('menuitem', { name: '로그아웃' })).toBeVisible();
  await expect(page.getByRole('menuitemradio')).toHaveCount(0);
});

test('재직 중인 회사가 없으면 회사 화면 대신 안내를 보이고, 설정은 쓸 수 있다', async ({ page }) => {
  let partnersCalled = false;
  await mockApi(page, {
    'POST /auth/refresh': json({ accessToken: ACCESS_TOKEN }),
    'GET /auth/me': json({ ...ME, memberships: [] }),
    'GET /partners': (route) => {
      partnersCalled = true;
      return route.fulfill({ json: { items: [], total: 0, page: 1, size: 20 } });
    },
  });

  await page.goto('/');
  await expect(page.getByRole('heading', { name: '소속된 회사가 없어요' })).toBeVisible();
  await expect(page.getByRole('button', { name: new RegExp(ME.name) })).toContainText(ME.email);

  await page.goto('/partners');
  await expect(page.getByRole('heading', { name: '소속된 회사가 없어요' })).toBeVisible();
  expect(partnersCalled).toBe(false);

  await page.getByRole('link', { name: '설정' }).click();
  await expect(page.getByRole('heading', { name: '소속된 회사가 없어요' })).toHaveCount(0);
});
