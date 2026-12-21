import { expect, test, type Route } from '@playwright/test';

import { ACCESS_TOKEN, json, ME, mockApi } from './mockApi.ts';

const loggedIn = { 'POST /auth/refresh': json({ accessToken: ACCESS_TOKEN }) };

const MEMBERS = [
  {
    id: 'm-owner',
    userId: ME.id,
    name: ME.name,
    email: ME.email,
    role: 'OWNER',
    status: 'ACTIVE',
    joinedAt: '2026-12-01T00:00:00Z',
    leftAt: null,
  },
  {
    id: 'm-staff',
    userId: 'user-2',
    name: '이직원',
    email: 'staff@example.com',
    role: 'STAFF',
    status: 'ACTIVE',
    joinedAt: '2026-12-10T00:00:00Z',
    leftAt: null,
  },
];

const INVITATION = {
  id: 'inv-1',
  inviteeEmail: 'new@example.com',
  role: 'STAFF',
  status: 'PENDING',
  expiresAt: '2026-12-28T00:00:00Z',
  createdAt: '2026-12-21T00:00:00Z',
  invitedBy: { name: ME.name },
};

// 요청 본문을 모아 두고 성공으로 답한다
function capture(bodies: unknown[], body: unknown = {}) {
  return (route: Route) => {
    bodies.push(route.request().postDataJSON());
    return route.fulfill({ json: body });
  };
}

test('사이드바에서 직원을 열면 목록이 보이고, 대표는 직원의 역할을 바꾸고 정지한다', async ({ page }) => {
  const bodies: unknown[] = [];
  await mockApi(page, {
    ...loggedIn,
    'GET /members': json(MEMBERS),
    'PATCH /members/m-staff': capture(bodies),
  });

  await page.goto('/');
  await page.getByRole('link', { name: '직원' }).click();
  await expect(page).toHaveURL('/members');
  await expect(page.getByRole('row', { name: /홍길동/ })).toContainText('(나)');

  // 자기 자신(대표)은 바꿀 수 없다
  await expect(page.getByRole('combobox', { name: '홍길동 역할' })).toHaveCount(0);

  await page.getByRole('combobox', { name: '이직원 역할' }).selectOption('MANAGER');
  await page.getByRole('button', { name: '이직원 정지' }).click();
  await expect.poll(() => bodies).toEqual([{ role: 'MANAGER' }, { status: 'SUSPENDED' }]);
});

test('퇴사 처리는 확인한 뒤에만 보낸다', async ({ page }) => {
  const bodies: unknown[] = [];
  await mockApi(page, { ...loggedIn, 'GET /members': json(MEMBERS), 'PATCH /members/m-staff': capture(bodies) });
  await page.goto('/members');

  page.once('dialog', (dialog) => void dialog.dismiss());
  await page.getByRole('button', { name: '이직원 퇴사 처리' }).click();
  expect(bodies).toEqual([]);

  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: '이직원 퇴사 처리' }).click();
  await expect.poll(() => bodies).toEqual([{ status: 'LEFT' }]);
});

test('직원(STAFF)에게는 초대 탭과 변경 버튼이 보이지 않는다', async ({ page }) => {
  await mockApi(page, {
    ...loggedIn,
    'GET /auth/me': json({ ...ME, memberships: [{ ...ME.memberships[0], role: 'STAFF' }] }),
    'GET /members': json(MEMBERS),
  });
  await page.goto('/members?tab=invitations');

  await expect(page.getByRole('row', { name: /이직원/ })).toBeVisible();
  await expect(page.getByRole('tab', { name: '초대' })).toHaveCount(0);
  await expect(page.getByRole('combobox', { name: '이직원 역할' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '이직원 정지' })).toHaveCount(0);
});

test('초대 탭에서 이메일을 확인하고 초대 메일을 보낸다', async ({ page }) => {
  const bodies: unknown[] = [];
  await mockApi(page, {
    ...loggedIn,
    'GET /invitations': json([INVITATION]),
    'POST /invitations': capture(bodies, INVITATION),
  });
  await page.goto('/members?tab=invitations');
  await expect(page.getByRole('row', { name: /new@example.com/ })).toContainText('대기');

  const form = page.getByRole('form', { name: '직원 초대' });
  await form.getByRole('button', { name: '초대 메일 보내기' }).click();
  await expect(form).toContainText('초대할 이메일을 입력하세요');
  await expect(page.getByRole('textbox', { name: '이메일' })).toHaveAttribute('aria-invalid', 'true');

  await page.getByRole('textbox', { name: '이메일' }).fill('boss@example.com');
  await form.getByRole('combobox', { name: '역할' }).selectOption('MANAGER');
  await form.getByRole('button', { name: '초대 메일 보내기' }).click();

  await expect(page.getByRole('status')).toHaveText('boss@example.com로 초대 메일을 보냈어요');
  expect(bodies).toEqual([{ email: 'boss@example.com', role: 'MANAGER' }]);
});

test('이미 초대한 이메일이면 이메일 칸 아래에 알려 준다', async ({ page }) => {
  await mockApi(page, {
    ...loggedIn,
    'GET /invitations': json([]),
    'POST /invitations': json({ message: '이미 초대한 이메일입니다' }, 409),
  });
  await page.goto('/members?tab=invitations');

  await page.getByRole('textbox', { name: '이메일' }).fill('new@example.com');
  await page.getByRole('button', { name: '초대 메일 보내기' }).click();
  await expect(page.getByRole('form', { name: '직원 초대' })).toContainText('이미 초대한 이메일입니다');
});

test('보낸 초대를 다시 보내거나 취소한다', async ({ page }) => {
  const calls = await mockApi(page, {
    ...loggedIn,
    'GET /invitations': json([INVITATION]),
    'POST /invitations/inv-1/resend': json(INVITATION),
    'POST /invitations/inv-1/cancel': (route) => route.fulfill({ status: 204 }),
  });
  await page.goto('/members?tab=invitations');

  await page.getByRole('button', { name: 'new@example.com 다시 보내기' }).click();
  await expect(page.getByRole('status')).toHaveText('new@example.com로 초대 메일을 다시 보냈어요');

  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'new@example.com 초대 취소' }).click();
  await expect(page.getByRole('status')).toHaveText('초대를 취소했어요');
  expect(calls).toContain('POST /invitations/inv-1/cancel');
});
