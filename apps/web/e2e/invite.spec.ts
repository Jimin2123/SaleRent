import { expect, test, type Route } from '@playwright/test';

import { ACCESS_TOKEN, json, ME, mockApi } from './mockApi.ts';

const PREVIEW = {
  companyName: '한빛렌탈',
  role: 'STAFF',
  inviteeEmail: 'new@example.com',
  expiresAt: '2026-12-28T00:00:00Z',
  hasAccount: false,
};

const LINK = '/invite#token=invite-token';

// 요청 본문을 모아 두고 주어진 응답을 돌려준다
function capture(bodies: unknown[], body: unknown = {}) {
  return (route: Route) => {
    bodies.push(route.request().postDataJSON());
    return route.fulfill({ json: body });
  };
}

test('링크에 토큰이 없으면 다시 눌러 달라고 안내한다', async ({ page }) => {
  await mockApi(page);
  await page.goto('/invite');
  await expect(page.getByRole('alert')).toContainText('초대 링크가 올바르지 않습니다');
});

test('만료되거나 쓴 링크면 그 이유를 보여 준다', async ({ page }) => {
  await mockApi(page, {
    'POST /invitation-links/preview': json({ message: '만료되었거나 사용할 수 없는 초대입니다' }, 404),
  });
  await page.goto(LINK);
  await expect(page.getByRole('alert')).toHaveText('만료되었거나 사용할 수 없는 초대입니다');
});

test('계정이 없으면 초대받은 이메일로 가입하고 바로 시작한다', async ({ page }) => {
  const previews: unknown[] = [];
  const signups: unknown[] = [];
  await mockApi(page, {
    'POST /invitation-links/preview': capture(previews, PREVIEW),
    'POST /auth/signup/invitation': capture(signups, { accessToken: ACCESS_TOKEN }),
  });
  await page.goto(LINK);

  await expect(page.getByText('한빛렌탈에서 직원(으)로 초대했어요.')).toBeVisible();
  // 개발 모드(StrictMode)에서는 확인 요청이 두 번 갈 수 있다
  expect(previews).toContainEqual({ token: 'invite-token' });
  await expect(page.getByRole('textbox', { name: '이메일' })).toHaveValue('new@example.com');

  const form = page.getByRole('form', { name: '초대로 가입' });
  await form.getByRole('button', { name: '가입하고 시작하기' }).click();
  await expect(page.getByRole('textbox', { name: '이름' })).toHaveAttribute('aria-invalid', 'true');
  await expect(form).toContainText('비밀번호는 8자 이상이어야 합니다');

  await page.getByRole('textbox', { name: '이름' }).fill('박직원');
  await page.locator('input[name="password"]').fill('password1234');
  await page.locator('input[name="passwordConfirm"]').fill('password9999');
  await form.getByRole('button', { name: '가입하고 시작하기' }).click();
  await expect(form).toContainText('비밀번호가 일치하지 않습니다');

  await page.locator('input[name="passwordConfirm"]').fill('password1234');
  await form.getByRole('button', { name: '가입하고 시작하기' }).click();
  await expect(page).toHaveURL('/');
  expect(signups).toEqual([{ token: 'invite-token', name: '박직원', password: 'password1234' }]);
});

test('계정이 있으면 초대받은 이메일로 로그인한 뒤 수락한다', async ({ page }) => {
  const accepts: unknown[] = [];
  await mockApi(page, {
    'POST /invitation-links/preview': json({ ...PREVIEW, inviteeEmail: ME.email, hasAccount: true }),
    'POST /auth/login': json({ accessToken: ACCESS_TOKEN }),
    'POST /invitation-links/accept': capture(accepts, {
      company: { id: 'company-2', name: '한빛렌탈' },
      role: 'STAFF',
    }),
  });
  await page.goto(LINK);

  const form = page.getByRole('form', { name: '로그인하고 수락' });
  await expect(form.getByRole('textbox', { name: '이메일' })).toHaveValue(ME.email);
  await form.getByRole('button', { name: '로그인' }).click();
  await expect(form).toContainText('비밀번호를 입력하세요');

  await page.getByLabel('비밀번호').fill('password1234');
  await form.getByRole('button', { name: '로그인' }).click();
  await page.getByRole('button', { name: '초대 수락하기' }).click();

  await expect(page).toHaveURL('/');
  expect(accepts).toEqual([{ token: 'invite-token' }]);
});

test('다른 계정으로 로그인돼 있으면 로그아웃하고 다시 하도록 안내한다', async ({ page }) => {
  await mockApi(page, {
    'POST /auth/refresh': json({ accessToken: ACCESS_TOKEN }),
    'POST /invitation-links/preview': json({ ...PREVIEW, hasAccount: true }),
  });
  await page.goto(LINK);

  await expect(page.getByRole('alert')).toContainText('new@example.com 계정으로 로그인해야');
  await expect(page.getByRole('button', { name: '초대 수락하기' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '로그아웃' })).toBeVisible();
});
