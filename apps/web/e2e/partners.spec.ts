import { expect, test, type Route } from '@playwright/test';

import { ACCESS_TOKEN, json, mockApi } from './mockApi.ts';

const PARTNER = {
  id: 'partner-1',
  partyType: 'BUSINESS',
  name: '한빛상사',
  isSupplier: true,
  isCustomer: true,
  businessRegistrationNo: '1112233333',
  phone: '02-1234-5678',
  status: 'ACTIVE',
};

const loggedIn = { 'POST /auth/refresh': json({ accessToken: ACCESS_TOKEN }) };

const listOf = (items: unknown[], total = items.length) => json({ items, total, page: 1, size: 20 });

test('목록에 거래처가 보이고 검색·필터 조건으로 다시 부른다', async ({ page }) => {
  const queries: URLSearchParams[] = [];
  await mockApi(page, {
    ...loggedIn,
    'GET /partners': (route: Route) => {
      queries.push(new URL(route.request().url()).searchParams);
      return listOf([PARTNER])(route);
    },
  });

  await page.goto('/');
  await page.getByRole('link', { name: '거래처' }).click();

  const row = page.getByRole('row', { name: /한빛상사/ });
  await expect(row).toContainText('사업자');
  await expect(row).toContainText('매출 · 매입');
  await expect(row).toContainText('111-22-33333');
  await expect(row).toContainText('거래중');

  await page.getByLabel('거래처 검색').fill('한빛');
  await page.getByRole('main').getByRole('button', { name: '검색', exact: true }).click();
  await expect.poll(() => queries.at(-1)?.get('q')).toBe('한빛');

  await page.getByRole('button', { name: '매입거래처' }).click();
  await expect.poll(() => queries.at(-1)?.get('role')).toBe('SUPPLIER');
  expect(queries.at(-1)?.get('q')).toBe('한빛');

  await page.getByLabel('상태').selectOption('SUSPENDED');
  await expect.poll(() => queries.at(-1)?.get('status')).toBe('SUSPENDED');
  await expect(page).toHaveURL(/q=%ED%95%9C%EB%B9%9B/);
});

test('거래처가 많으면 페이지를 넘긴다', async ({ page }) => {
  const pages: (string | null)[] = [];
  await mockApi(page, {
    ...loggedIn,
    'GET /partners': (route: Route) => {
      pages.push(new URL(route.request().url()).searchParams.get('page'));
      return listOf([PARTNER], 45)(route);
    },
  });

  await page.goto('/partners');
  await expect(page.getByText('1 / 3')).toBeVisible();
  await page.getByRole('button', { name: '다음' }).click();
  await expect(page.getByText('2 / 3')).toBeVisible();
  await expect.poll(() => pages.at(-1)).toBe('2');
});

test('사업자 거래처를 등록하면 목록으로 돌아간다', async ({ page }) => {
  let body: Record<string, unknown> | undefined;
  await mockApi(page, {
    ...loggedIn,
    'GET /partners': listOf([]),
    'GET /partners/duplicates': json([]),
    'POST /partners': (route: Route) => {
      body = route.request().postDataJSON() as Record<string, unknown>;
      return route.fulfill({ status: 201, json: PARTNER });
    },
  });

  await page.goto('/partners');
  await page.getByRole('link', { name: '거래처 등록' }).click();
  await page.getByText('매입거래처').click();
  await page.getByLabel('상호명').fill(' 한빛상사 ');
  await page.getByLabel('사업자등록번호').fill('1112233333');
  await expect(page.getByLabel('사업자등록번호')).toHaveValue('111-22-33333');
  await page.getByLabel('대표자명').fill('김한빛');
  await page.getByRole('button', { name: '주소 검색' }).click();
  await page.getByLabel('상세주소').fill('3층');
  await page.getByLabel('결제 수단').selectOption('CMS');
  await page.getByLabel('결제일 (매월)').fill('25');
  await page.getByRole('button', { name: '등록', exact: true }).click();

  await expect(page).toHaveURL('/partners');
  expect(body).toEqual({
    partyType: 'BUSINESS',
    name: '한빛상사',
    isCustomer: true,
    isSupplier: true,
    businessRegistrationNo: '1112233333',
    representativeName: '김한빛',
    zonecode: '06236',
    address: '서울 강남구 테헤란로 123',
    roadAddress: '서울 강남구 테헤란로 123',
    jibunAddress: '서울 강남구 역삼동 123',
    buildingName: '테스트빌딩',
    addressDetail: '3층',
    defaultPaymentMethod: 'CMS',
    defaultPaymentDay: 25,
  });
});

test('개인을 고르면 사업자 정보 칸이 사라지고 사업자 정보를 보내지 않는다', async ({ page }) => {
  let body: Record<string, unknown> | undefined;
  await mockApi(page, {
    ...loggedIn,
    'GET /partners': listOf([]),
    'POST /partners': (route: Route) => {
      body = route.request().postDataJSON() as Record<string, unknown>;
      return route.fulfill({ status: 201, json: PARTNER });
    },
  });

  await page.goto('/partners/new');
  await page.getByText('개인', { exact: true }).click();
  await expect(page.getByLabel('사업자등록번호')).toBeHidden();
  await page.getByLabel(/^이름/).fill('홍길동');
  await page.getByLabel('전화번호', { exact: true }).fill('010-1234-5678');
  await page.getByRole('button', { name: '등록', exact: true }).click();

  await expect(page).toHaveURL('/partners');
  expect(body).toEqual({
    partyType: 'INDIVIDUAL',
    name: '홍길동',
    isCustomer: true,
    isSupplier: false,
    phone: '010-1234-5678',
  });
});

test('빠진 필수 칸은 그 칸 아래에 빨갛게 알리고 그 칸으로 옮겨 간다', async ({ page }) => {
  const calls = await mockApi(page, loggedIn);

  await page.goto('/partners/new');
  await page.getByText('매출거래처').click();
  await page.getByRole('button', { name: '등록', exact: true }).click();

  const name = page.getByLabel('상호명');
  await expect(name).toHaveAttribute('aria-invalid', 'true');
  await expect(name).toHaveAccessibleDescription('이름을 입력하세요');
  await expect(page.getByText('매출거래처와 매입거래처 중 하나 이상 선택하세요')).toBeVisible();
  // 위에서부터 첫 번째 잘못된 칸 (거래처 종류)
  await expect(page.getByRole('checkbox', { name: '매출거래처' })).toBeFocused();

  // 고친 칸의 오류는 바로 사라진다
  await name.fill('한빛상사');
  await expect(name).not.toHaveAttribute('aria-invalid');
  await expect(page.getByText('이름을 입력하세요')).toHaveCount(0);
  expect(calls).not.toContain('POST /partners');
});

test('같은 사업자번호 거래처가 있으면 경고하지만 등록은 된다', async ({ page }) => {
  await mockApi(page, {
    ...loggedIn,
    'GET /partners': listOf([]),
    'GET /partners/duplicates': json([{ id: 'partner-1', name: '한빛상사', status: 'SUSPENDED' }]),
    'POST /partners': json(PARTNER, 201),
  });

  await page.goto('/partners/new');
  await page.getByLabel('상호명').fill('한빛상사 2호점');
  await page.getByLabel('사업자등록번호').fill('1112233333');
  await expect(page.getByRole('status')).toContainText('한빛상사(거래중지)');

  await page.getByLabel('사업자등록번호').press('Backspace');
  await expect(page.getByRole('status')).toBeHidden();
  await page.getByLabel('사업자등록번호').pressSequentially('3');
  await expect(page.getByRole('status')).toBeVisible();

  await page.getByRole('button', { name: '등록', exact: true }).click();
  await expect(page).toHaveURL('/partners');
});

test('담당자를 여러 명 넣고 대표를 골라 함께 등록한다', async ({ page }) => {
  let body: Record<string, unknown> | undefined;
  await mockApi(page, {
    ...loggedIn,
    'GET /partners': listOf([]),
    'POST /partners': (route: Route) => {
      body = route.request().postDataJSON() as Record<string, unknown>;
      return route.fulfill({ status: 201, json: PARTNER });
    },
  });

  await page.goto('/partners/new');
  await page.getByLabel('상호명').fill('한빛학원');
  await page.getByLabel('담당자 1 이름').fill('김실장');
  await page.getByLabel('담당자 1 직책').fill('행정실장');
  await page.getByRole('button', { name: '+ 담당자 추가' }).click();
  await page.getByLabel('담당자 2 이름').fill('이원장');
  await page.getByLabel('담당자 2 전화번호').fill('010-2222-3333');
  await page.getByRole('group', { name: '담당자 2' }).getByLabel('대표 담당자').check();
  await page.getByRole('button', { name: '+ 담당자 추가' }).click();
  await page.getByRole('button', { name: '등록', exact: true }).click();

  await expect(page).toHaveURL('/partners');
  expect(body?.contacts).toEqual([
    { name: '김실장', title: '행정실장', isPrimary: false },
    { name: '이원장', phone: '010-2222-3333', isPrimary: true },
  ]);
});

test('담당자 칸을 쓰다가 이름을 비우면 요청 없이 안내한다', async ({ page }) => {
  const calls = await mockApi(page, loggedIn);

  await page.goto('/partners/new');
  await page.getByLabel('상호명').fill('한빛학원');
  await page.getByLabel('담당자 1 전화번호').fill('010-2222-3333');
  await page.getByRole('button', { name: '등록', exact: true }).click();

  const contactName = page.getByLabel('담당자 1 이름');
  await expect(contactName).toHaveAccessibleDescription('담당자 이름을 입력하세요');
  await expect(contactName).toBeFocused();
  expect(calls).not.toContain('POST /partners');
});

test('전화번호는 입력하는 대로 -가 들어간다', async ({ page }) => {
  await mockApi(page, loggedIn);
  await page.goto('/partners/new');

  const phone = page.getByLabel('전화번호', { exact: true });
  for (const [typed, shown] of [
    ['021234567', '02-123-4567'],
    ['0212345678', '02-1234-5678'],
    ['0311234567', '031-123-4567'],
    ['01012345678', '010-1234-5678'],
    ['15881234', '1588-1234'],
  ]) {
    await phone.clear();
    await phone.pressSequentially(typed);
    await expect(phone).toHaveValue(shown);
  }

  const contactPhone = page.getByLabel('담당자 1 전화번호');
  await contactPhone.pressSequentially('01098765432');
  await expect(contactPhone).toHaveValue('010-9876-5432');
});
