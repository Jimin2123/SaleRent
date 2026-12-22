import { expect, test, type Route } from '@playwright/test';

import { ACCESS_TOKEN, json, ME, mockApi } from './mockApi.ts';

const CONTACT = {
  id: 'contact-1',
  name: '김실장',
  title: '행정실장',
  department: null,
  phone: '010-1111-2222',
  email: null,
  isPrimary: true,
  isActive: true,
  memo: null,
};

const PARTNER = {
  id: 'partner-1',
  partyType: 'BUSINESS',
  name: '한빛학원',
  isSupplier: false,
  isCustomer: true,
  businessRegistrationNo: '1112233333',
  phone: '02-1234-5678',
  email: null,
  taxInvoiceEmail: 'tax@hanbit.kr',
  representativeName: '홍길동',
  businessType: '교육',
  businessItem: '학원',
  zonecode: '06236',
  address: '서울 강남구 테헤란로 123',
  addressDetail: '3층',
  roadAddress: '서울 강남구 테헤란로 123',
  jibunAddress: null,
  buildingName: null,
  defaultPaymentMethod: 'CMS',
  defaultPaymentDay: 25,
  memo: null,
  status: 'ACTIVE',
  createdAt: '2026-12-01T00:00:00Z',
  contacts: [CONTACT, { ...CONTACT, id: 'contact-2', name: '이원장', title: null, isPrimary: false }],
  sites: [],
};

const loggedIn = { 'POST /auth/refresh': json({ accessToken: ACCESS_TOKEN }) };

// 요청 본문을 모아 두고 성공으로 답한다
function capture(bodies: unknown[]) {
  return (route: Route) => {
    bodies.push(route.request().postDataJSON());
    return route.fulfill({ json: {} });
  };
}

test('목록에서 거래처를 누르면 상세의 기본 정보가 보인다', async ({ page }) => {
  await mockApi(page, {
    ...loggedIn,
    'GET /partners': json({ items: [PARTNER], total: 1, page: 1, size: 20 }),
    'GET /partners/partner-1': json(PARTNER),
  });

  await page.goto('/partners');
  await page
    .getByRole('row', { name: /한빛학원/ })
    .getByRole('cell', { name: '사업자' })
    .click();

  await expect(page).toHaveURL('/partners/partner-1');
  await expect(page.getByRole('heading', { name: '한빛학원' })).toBeVisible();
  const panel = page.getByRole('tabpanel');
  await expect(panel).toContainText('111-22-33333');
  await expect(panel).toContainText('(06236) 서울 강남구 테헤란로 123 3층');
  await expect(panel).toContainText('자동이체(CMS)');
  await expect(panel).toContainText('매월 25일');
});

test('수정 화면은 기존 값으로 채워지고, 비운 칸은 null로 보낸다', async ({ page }) => {
  const bodies: unknown[] = [];
  await mockApi(page, {
    ...loggedIn,
    'GET /partners/partner-1': json(PARTNER),
    'PATCH /partners/partner-1': capture(bodies),
  });

  await page.goto('/partners/partner-1');
  await page.getByRole('link', { name: '수정' }).click();

  await expect(page.getByLabel('상호명')).toHaveValue('한빛학원');
  await expect(page.getByLabel('사업자등록번호')).toHaveValue('111-22-33333');
  await expect(page.getByLabel('상세주소')).toHaveValue('3층');
  // 담당자는 상세의 담당자 탭에서 고친다
  await expect(page.getByLabel('담당자 1 이름')).toHaveCount(0);

  await page.getByLabel('상호명').fill('한빛수학학원');
  await page.getByLabel('대표자명').fill('');
  await page.getByRole('button', { name: '저장' }).click();

  await expect(page).toHaveURL('/partners/partner-1');
  expect(bodies[0]).toMatchObject({
    name: '한빛수학학원',
    representativeName: null,
    email: null,
    defaultPaymentDay: 25,
  });
});

test('대표·매니저는 거래 상태를 바꾸고, 직원에게는 상태만 보인다', async ({ page }) => {
  const bodies: unknown[] = [];
  await mockApi(page, {
    ...loggedIn,
    'GET /partners/partner-1': json(PARTNER),
    'PATCH /partners/partner-1/status': capture(bodies),
  });
  await page.goto('/partners/partner-1');
  await page.getByLabel('거래 상태').selectOption('SUSPENDED');
  await expect.poll(() => bodies).toEqual([{ status: 'SUSPENDED' }]);

  const staff = { ...ME, memberships: [{ ...ME.memberships[0], role: 'STAFF' }] };
  await page.unrouteAll();
  await mockApi(page, { ...loggedIn, 'GET /auth/me': json(staff), 'GET /partners/partner-1': json(PARTNER) });
  await page.reload();
  await expect(page.getByRole('heading', { name: '한빛학원' })).toBeVisible();
  await expect(page.getByLabel('거래 상태')).toHaveCount(0);
  await expect(page.getByRole('main')).toContainText('거래중');
});

test('담당자를 추가하고, 대표를 바꾸고, 비활성으로 둔다', async ({ page }) => {
  const posts: unknown[] = [];
  const patches: unknown[] = [];
  await mockApi(page, {
    ...loggedIn,
    'GET /partners/partner-1': json(PARTNER),
    'POST /partners/partner-1/contacts': capture(posts),
    'PATCH /partners/partner-1/contacts/contact-2': capture(patches),
  });

  await page.goto('/partners/partner-1');
  await page.getByRole('tab', { name: /담당자/ }).click();
  await expect(page).toHaveURL('/partners/partner-1?tab=contacts');
  await expect(page.getByRole('radio', { name: '김실장 대표 담당자' })).toBeChecked();

  await page.getByRole('button', { name: '+ 담당자 추가' }).click();
  const form = page.getByRole('form', { name: '담당자 추가' });
  await form.getByRole('button', { name: '저장' }).click();
  await expect(form.getByLabel(/^이름/)).toHaveAccessibleDescription('담당자 이름을 입력하세요');
  await form.getByLabel(/^이름/).fill('박주임');
  await form.getByLabel('전화번호').fill('010-3333-4444');
  await form.getByLabel('메모').fill('오전만 통화 가능');
  // 이미 대표가 있으면 새 담당자는 대표로 미리 체크하지 않는다
  await expect(form.getByLabel('대표 담당자로 지정')).not.toBeChecked();
  await form.getByRole('button', { name: '저장' }).click();
  await expect
    .poll(() => posts)
    .toEqual([{ name: '박주임', phone: '010-3333-4444', memo: '오전만 통화 가능', isPrimary: false }]);

  // 목 서버라 다시 불러와도 그대로여서 check() 대신 click()
  await page.getByRole('radio', { name: '이원장 대표 담당자' }).click();
  await page.getByRole('button', { name: '이원장 비활성' }).click();
  await expect.poll(() => patches).toEqual([{ isPrimary: true }, { isActive: false }]);
});

test('담당자 수정 폼에서 대표를 켜고 끄고, 비활성 담당자는 대표로 못 고른다', async ({ page }) => {
  const patches: unknown[] = [];
  const inactive = { ...CONTACT, id: 'contact-3', name: '최퇴사', isPrimary: false, isActive: false };
  await mockApi(page, {
    ...loggedIn,
    'GET /partners/partner-1': json({ ...PARTNER, contacts: [...PARTNER.contacts, inactive] }),
    'PATCH /partners/partner-1/contacts/contact-1': capture(patches),
  });

  await page.goto('/partners/partner-1?tab=contacts');
  await expect(page.getByRole('radio', { name: '최퇴사 대표 담당자' })).toBeDisabled();
  await page.getByRole('button', { name: '최퇴사 수정' }).click();
  await expect(page.getByLabel('대표 담당자로 지정')).toBeDisabled();
  await page.getByRole('button', { name: '취소' }).click();

  await page.getByRole('button', { name: '김실장 수정' }).click();
  const form = page.getByRole('form', { name: '담당자 수정' });
  await expect(form.getByLabel('대표 담당자로 지정')).toBeChecked();
  await form.getByLabel('대표 담당자로 지정').uncheck();
  await form.getByRole('button', { name: '저장' }).click();
  await expect.poll(() => patches).toEqual([expect.objectContaining({ name: '김실장', isPrimary: false, memo: null })]);
});

test('장소를 주소 검색으로 추가한다', async ({ page }) => {
  const posts: unknown[] = [];
  await mockApi(page, {
    ...loggedIn,
    'GET /partners/partner-1': json(PARTNER),
    'POST /partners/partner-1/sites': capture(posts),
  });

  await page.goto('/partners/partner-1?tab=sites');
  await expect(page.getByRole('tabpanel')).toContainText('등록된 장소가 없습니다');
  await page.getByRole('button', { name: '+ 장소 추가' }).click();
  const form = page.getByRole('form', { name: '장소 추가' });
  await form.getByLabel(/^장소 이름/).fill('본관 2층');
  await form.getByRole('button', { name: '주소 검색' }).click();
  await form.getByLabel('상세주소').fill('201호');
  await form.getByRole('button', { name: '저장' }).click();

  await expect
    .poll(() => posts)
    .toEqual([
      {
        name: '본관 2층',
        zonecode: '06236',
        address: '서울 강남구 테헤란로 123',
        roadAddress: '서울 강남구 테헤란로 123',
        jibunAddress: '서울 강남구 역삼동 123',
        buildingName: '테스트빌딩',
        addressDetail: '201호',
      },
    ]);
});

const CONTRACT = {
  id: 'contract-1',
  contractNo: 'RC-000001',
  status: 'ACTIVE',
  startDate: '2026-01-01T00:00:00.000Z',
  endDate: '2999-12-31T00:00:00.000Z',
  partner: { id: 'partner-1', name: '한빛학원' },
  itemCount: 1,
  monthlyFeeTotal: 80000,
};

test('거래처 상세의 계약 탭에서 그 거래처의 계약을 본다', async ({ page }) => {
  let query: URLSearchParams | undefined;
  await mockApi(page, {
    ...loggedIn,
    'GET /partners/partner-1': json(PARTNER),
    'GET /rental-contracts': (route: Route) => {
      query = new URL(route.request().url()).searchParams;
      return json({ items: [CONTRACT], total: 1, page: 1, size: 10 })(route);
    },
  });
  await page.goto('/partners/partner-1');
  // 탭을 열기 전에도 계약 수가 보인다
  await expect(page.getByRole('tab', { name: '계약 1', exact: true })).toBeVisible();
  await page.getByRole('tab', { name: '계약' }).click();
  await expect(page.getByRole('row', { name: /RC-000001/ })).toContainText('80,000원');
  await expect(page.getByRole('link', { name: 'RC-000001' })).toHaveAttribute('href', '/rental-contracts/contract-1');
  expect(query?.get('partnerId')).toBe('partner-1');
});
