import { expect, test, type Page } from '@playwright/test';

import { ACCESS_TOKEN, json, ME, mockApi } from './mockApi.ts';

async function agreeTerms(page: Page) {
  await page.getByLabel('전체 동의').check();
  await page.getByRole('button', { name: '동의하고 가입하기' }).click();
}

async function fillCompany(page: Page) {
  await page.getByText('개인사업자').click();
  await page.getByLabel('상호명').fill('렌탈회사');
  await page.getByLabel('사업자등록번호').fill('1234567890');
  await page.getByLabel('대표자명').fill('홍길동');
  await page.getByRole('button', { name: '주소 검색' }).click();
  await expect(page.getByLabel('우편번호')).toHaveValue('06236');
}

test('약관 동의 전에는 가입 정보 입력으로 넘어갈 수 없다', async ({ page }) => {
  await mockApi(page);

  await page.goto('/terms');
  const next = page.getByRole('button', { name: '동의하고 가입하기' });
  await expect(next).toBeDisabled();
  await page.getByLabel('이용약관 동의').check();
  await expect(next).toBeDisabled();
  await page.getByLabel('개인정보처리방침 동의').check();
  await expect(next).toBeEnabled();
});

test('이메일로 가입하면 로그인 상태로 첫 화면에 간다', async ({ page }) => {
  let body: Record<string, any> = {};
  await mockApi(page, {
    'POST /auth/signup': (route) => {
      body = route.request().postDataJSON();
      return route.fulfill({ status: 201, json: { accessToken: ACCESS_TOKEN } });
    },
  });

  await page.goto('/terms');
  await agreeTerms(page);
  await expect(page).toHaveURL('/register');
  await page.getByLabel('이메일').fill('admin@example.com');
  await page.getByPlaceholder('8자 이상 입력').fill('password123');
  await page.getByLabel('비밀번호 확인').fill('password123');
  await page.getByLabel('이름').fill('홍길동');
  await fillCompany(page);
  await page.getByRole('button', { name: '가입하기' }).click();

  await expect(page).toHaveURL('/');
  await expect(page.getByRole('button', { name: new RegExp(ME.name) })).toBeVisible();
  expect(body).toMatchObject({
    email: 'admin@example.com',
    password: 'password123',
    name: '홍길동',
    company: {
      name: '렌탈회사',
      companyType: 'INDIVIDUAL',
      businessRegistrationNo: '1234567890',
      representativeName: '홍길동',
      zonecode: '06236',
      address: '서울 강남구 테헤란로 123',
    },
  });
});

test('비밀번호 확인이 다르면 요청 없이 안내한다', async ({ page }) => {
  const calls = await mockApi(page);

  await page.goto('/register');
  await page.getByLabel('이메일').fill('admin@example.com');
  await page.getByPlaceholder('8자 이상 입력').fill('password123');
  await page.getByLabel('비밀번호 확인').fill('password124');
  await page.getByRole('button', { name: '가입하기' }).click();

  await expect(page.getByRole('alert')).toHaveText('비밀번호가 일치하지 않습니다');
  expect(calls).not.toContain('POST /auth/signup');
});

test('이미 가입된 이메일이면 서버가 준 이유가 보인다', async ({ page }) => {
  await mockApi(page, { 'POST /auth/signup': json({ message: '이미 가입된 이메일입니다' }, 409) });

  await page.goto('/register');
  await page.getByLabel('이메일').fill('admin@example.com');
  await page.getByPlaceholder('8자 이상 입력').fill('password123');
  await page.getByLabel('비밀번호 확인').fill('password123');
  await page.getByLabel('이름').fill('홍길동');
  await fillCompany(page);
  await page.getByRole('button', { name: '가입하기' }).click();

  await expect(page.getByRole('alert')).toHaveText('이미 가입된 이메일입니다');
});

test('소셜 가입은 이름을 미리 채우고 이메일·비밀번호 없이 가입한다', async ({ page }) => {
  let body: Record<string, any> = {};
  await mockApi(page, {
    'POST /auth/social/signup/prefill': json({ provider: 'KAKAO', name: '김카카오', email: null }),
    'POST /auth/social/signup': (route) => {
      body = route.request().postDataJSON();
      return route.fulfill({ status: 201, json: { accessToken: ACCESS_TOKEN } });
    },
  });

  await page.goto('/signup/social?ticket=ticket-1');
  await agreeTerms(page);
  await expect(page).toHaveURL('/register?ticket=ticket-1');
  await expect(page.getByText('Kakao 계정으로 가입')).toBeVisible();
  await expect(page.getByLabel('이름')).toHaveValue('김카카오');
  await expect(page.getByPlaceholder('8자 이상 입력')).toHaveCount(0);
  await fillCompany(page);
  await page.getByRole('button', { name: '가입하기' }).click();

  await expect(page).toHaveURL('/');
  await expect(page.getByRole('button', { name: new RegExp(ME.name) })).toBeVisible();
  expect(body).toMatchObject({ ticket: 'ticket-1', name: '김카카오' });
  expect(body).not.toHaveProperty('email');
});

test('소셜 가입 티켓이 만료됐으면 다시 로그인하라고 안내한다', async ({ page }) => {
  await mockApi(page, { 'POST /auth/social/signup/prefill': json({ message: 'Unauthorized' }, 401) });

  await page.goto('/register?ticket=expired');

  await expect(page.getByRole('alert')).toHaveText('가입 시간이 지났습니다. 소셜 로그인을 다시 해 주세요');
  await expect(page.getByRole('button', { name: '가입하기' })).toHaveCount(0);
});
