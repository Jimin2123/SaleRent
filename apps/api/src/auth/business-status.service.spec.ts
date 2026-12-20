import { ServiceUnavailableException, UnprocessableEntityException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';

import { BusinessStatusService } from './business-status.service.js';

const STATUS_URL = 'https://nts.example.com/status';
const B_NO = '1234567890';

function serviceWith(env: Record<string, string>) {
  const config = {
    get: (key: string) => env[key],
    getOrThrow: (key: string) => env[key],
  } as unknown as ConfigService;
  return new BusinessStatusService(config);
}

function respond(body: unknown, status = 200) {
  return vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }));
}

function statusBody(code: string) {
  return { status_code: 'OK', data: [{ b_no: B_NO, b_stt_cd: code }] };
}

describe('BusinessStatusService.assertActive', () => {
  const service = serviceWith({ NTS_SERVICE_KEY: 'key/with+chars==', NTS_STATUS_URL: STATUS_URL });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('계속사업자(01)면 통과하고, 서비스키를 인코딩해 번호를 보낸다', async () => {
    const fetchMock = respond(statusBody('01'));
    vi.stubGlobal('fetch', fetchMock);

    await expect(service.assertActive(B_NO)).resolves.toBeUndefined();
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${STATUS_URL}?serviceKey=key%2Fwith%2Bchars%3D%3D`);
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body as string)).toEqual({ b_no: [B_NO] });
  });

  it.each([
    ['02', '휴업'],
    ['03', '폐업'],
    ['', '등록되지 않은'],
  ])('상태 코드 "%s"면 422 (%s)', async (code, message) => {
    vi.stubGlobal('fetch', respond(statusBody(code)));

    const error = await service.assertActive(B_NO).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(UnprocessableEntityException);
    expect((error as Error).message).toContain(message);
  });

  it('응답에 그 번호가 없으면 등록되지 않은 번호로 422', async () => {
    vi.stubGlobal('fetch', respond({ status_code: 'OK', data: [] }));

    await expect(service.assertActive(B_NO)).rejects.toBeInstanceOf(UnprocessableEntityException);
  });

  it.each([
    ['HTTP 오류', () => respond({ code: -4, msg: '등록되지 않은 인증키' }, 401)],
    ['status_code가 OK가 아님', () => respond({ status_code: 'BAD_JSON_REQUEST' })],
    ['네트워크 오류·타임아웃', () => vi.fn().mockRejectedValue(new Error('timeout'))],
  ])('%s면 503', async (_name, fetchMock) => {
    vi.stubGlobal('fetch', fetchMock());

    await expect(service.assertActive(B_NO)).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('서비스키가 없으면 조회하지 않고 통과한다', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await expect(serviceWith({ NTS_STATUS_URL: STATUS_URL }).assertActive(B_NO)).resolves.toBeUndefined();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
