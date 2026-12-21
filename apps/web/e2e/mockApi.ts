import type { Page, Route } from '@playwright/test';

// 테스트용 api 주소. 실제 서버는 없고 아래 mockApi가 모든 요청에 답한다
export const API_URL = 'http://localhost:3999/api/v1';

export const ACCESS_TOKEN = 'test-access-token';

export const ME = {
  id: 'user-1',
  name: '홍길동',
  email: 'admin@example.com',
  memberships: [{ company: { id: 'company-1', name: '렌탈회사' }, role: 'OWNER' }],
};

type Handler = (route: Route) => Promise<void> | void;

// 주소 뒤쪽(예: 'POST /auth/login')별 응답. 정하지 않은 요청은 404
export type ApiHandlers = Record<string, Handler>;

export const json =
  (body: unknown, status = 200): Handler =>
  (route) =>
    route.fulfill({ status, json: body });

// 로그인된 사용자 정보 응답
export const meOk = json(ME);

// api 요청을 가로챈다. 기본은 비로그인(리프레시 쿠키 없음) 상태다
export async function mockApi(page: Page, handlers: ApiHandlers = {}): Promise<string[]> {
  const calls: string[] = [];
  const all: ApiHandlers = {
    'POST /auth/refresh': json({ message: 'Unauthorized' }, 401),
    'GET /auth/me': meOk,
    ...handlers,
  };

  await page.route(`${API_URL}/**`, async (route) => {
    const request = route.request();
    const key = `${request.method()} ${new URL(request.url()).pathname.replace('/api/v1', '')}`;
    calls.push(key);
    const handler = all[key];
    if (handler) await handler(route);
    else await route.fulfill({ status: 404, json: { message: `mock 없음: ${key}` } });
  });

  // 카카오 우편번호 팝업 대신, 열자마자 주소 하나를 고른 것처럼 답한다
  await page.route('https://t1.kakaocdn.net/**', (route) =>
    route.fulfill({ contentType: 'text/javascript', body: POSTCODE_STUB }),
  );

  return calls;
}

const POSTCODE_STUB = `
window.kakao = {
  Postcode: function (options) {
    this.open = function () {
      options.oncomplete({
        zonecode: '06236',
        userSelectedType: 'R',
        roadAddress: '서울 강남구 테헤란로 123',
        jibunAddress: '서울 강남구 역삼동 123',
        buildingName: '테스트빌딩',
      });
    };
  },
};
`;
