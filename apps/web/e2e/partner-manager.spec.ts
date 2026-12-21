import { expect, test, type Route } from '@playwright/test';

import { ACCESS_TOKEN, json, ME, mockApi } from './mockApi.ts';

const loggedIn = { 'POST /auth/refresh': json({ accessToken: ACCESS_TOKEN }) };

const member = (id: string, userId: string, name: string, status = 'ACTIVE') => ({
  id,
  userId,
  name,
  email: `${id}@example.com`,
  role: 'STAFF',
  status,
  joinedAt: '2026-12-01T00:00:00Z',
  leftAt: null,
});

const MEMBERS = [member('m-me', ME.id, ME.name), member('m-kim', 'user-2', '김직원')];

const PARTNER = {
  id: 'partner-1',
  partyType: 'INDIVIDUAL',
  name: '홍길동',
  isSupplier: false,
  isCustomer: true,
  businessRegistrationNo: null,
  phone: null,
  email: null,
  taxInvoiceEmail: null,
  representativeName: null,
  businessType: null,
  businessItem: null,
  zonecode: null,
  address: null,
  addressDetail: null,
  roadAddress: null,
  jibunAddress: null,
  buildingName: null,
  defaultPaymentMethod: null,
  defaultPaymentDay: null,
  memo: null,
  status: 'ACTIVE',
  createdAt: '2026-12-01T00:00:00Z',
  managerMemberId: 'm-old',
  managerMember: { id: 'm-old', status: 'SUSPENDED', user: { name: '박정지' } },
  contacts: [],
  sites: [],
};

// 요청 본문을 모아 두고 주어진 응답을 돌려준다
function capture(bodies: unknown[], body: unknown, status = 200) {
  return (route: Route) => {
    bodies.push(route.request().postDataJSON());
    return route.fulfill({ status, json: body });
  };
}

test('목록에 담당 직원이 보이고, 담당 직원으로 걸러 본다', async ({ page }) => {
  const queries: URLSearchParams[] = [];
  await mockApi(page, {
    ...loggedIn,
    'GET /members': json(MEMBERS),
    'GET /partners': (route: Route) => {
      queries.push(new URL(route.request().url()).searchParams);
      return route.fulfill({ json: { items: [PARTNER], total: 1, page: 1, size: 20 } });
    },
  });
  await page.goto('/partners');

  await expect(page.getByRole('row', { name: /홍길동/ })).toContainText('박정지 (정지)');
  await page.getByLabel('담당 직원').selectOption({ label: `${ME.name} (내 담당)` });
  await expect.poll(() => queries.at(-1)?.get('managerMemberId')).toBe('m-me');
  await expect(page).toHaveURL(/manager=m-me/);
});

test('상세 기본 정보에 담당 직원이 보인다', async ({ page }) => {
  await mockApi(page, { ...loggedIn, 'GET /partners/partner-1': json(PARTNER) });
  await page.goto('/partners/partner-1');
  await expect(page.getByRole('tabpanel')).toContainText('박정지 (정지)');
});

test('등록할 때 재직 중인 직원을 담당으로 고른다', async ({ page }) => {
  const bodies: unknown[] = [];
  await mockApi(page, {
    ...loggedIn,
    'GET /members': json([...MEMBERS, member('m-gone', 'user-3', '최정지', 'SUSPENDED')]),
    'GET /partners': json({ items: [], total: 0, page: 1, size: 20 }),
    'POST /partners': capture(bodies, PARTNER, 201),
  });
  await page.goto('/partners/new');

  await page.getByText('개인', { exact: true }).click();
  await page.getByLabel('이름').first().fill('홍길동');
  const select = page.getByLabel('담당 직원');
  await expect(select.getByRole('option')).toHaveText(['지정 안 함', ME.name, '김직원']);
  await select.selectOption({ label: '김직원' });
  await page.getByRole('button', { name: '등록' }).click();

  await expect.poll(() => bodies).toHaveLength(1);
  expect(bodies[0]).toMatchObject({ name: '홍길동', managerMemberId: 'm-kim' });
});

test('수정할 때 정지된 담당은 그대로 두거나 비울 수 있다', async ({ page }) => {
  const bodies: unknown[] = [];
  await mockApi(page, {
    ...loggedIn,
    'GET /members': json(MEMBERS),
    'GET /partners/partner-1': json(PARTNER),
    'PATCH /partners/partner-1': capture(bodies, PARTNER),
  });
  await page.goto('/partners/partner-1/edit');

  const select = page.getByLabel('담당 직원');
  await expect(select).toHaveValue('m-old');
  await page.getByRole('button', { name: '저장' }).click();
  await expect.poll(() => bodies).toHaveLength(1);
  expect(bodies[0]).not.toHaveProperty('managerMemberId');

  await page.goto('/partners/partner-1/edit');
  await page.getByLabel('담당 직원').selectOption('');
  await page.getByRole('button', { name: '저장' }).click();
  await expect.poll(() => bodies).toHaveLength(2);
  expect(bodies[1]).toMatchObject({ managerMemberId: null });
});

test('직원 목록을 못 불러와도 저장할 때 담당 직원을 지우지 않는다', async ({ page }) => {
  const bodies: unknown[] = [];
  const partner = {
    ...PARTNER,
    managerMemberId: 'm-kim',
    managerMember: { id: 'm-kim', status: 'ACTIVE', user: { name: '김직원' } },
  };
  await mockApi(page, {
    ...loggedIn,
    'GET /members': (route: Route) => route.fulfill({ status: 500, json: { message: '오류' } }),
    'GET /partners/partner-1': json(partner),
    'PATCH /partners/partner-1': capture(bodies, partner),
  });
  await page.goto('/partners/partner-1/edit');

  await expect(page.getByLabel('담당 직원')).toHaveValue('m-kim');
  await page.getByRole('button', { name: '저장' }).click();
  await expect.poll(() => bodies).toHaveLength(1);
  expect(bodies[0]).not.toHaveProperty('managerMemberId');
});
