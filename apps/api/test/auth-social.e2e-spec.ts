import { createHash, randomInt, randomUUID } from 'node:crypto';

import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { vi } from 'vitest';

import { AppModule } from './../src/app.module.js';
import { configureApp } from './../src/configs/app.config.js';
import { PrismaService } from './../src/prisma/prisma.service.js';
import { RedisService } from './../src/redis/redis.service.js';
import { listenLocal } from './helpers/listen.js';

// 구글·카카오·네이버 응답 목. 테스트마다 profile, kakaoProfile, naverProfile을 바꿔 끼운다
// 앱 모듈을 불러오기 전에 넣어야 .env 값보다 우선한다
vi.hoisted(() => {
  Object.assign(process.env, {
    GOOGLE_CLIENT_ID: 'test-client-id',
    GOOGLE_CLIENT_SECRET: 'test-client-secret',
    GOOGLE_CALLBACK_URL: 'http://localhost:3000/api/v1/auth/social/google/callback',
    GOOGLE_AUTHORIZE_URL: 'https://accounts.google.com/o/oauth2/v2/auth',
    GOOGLE_TOKEN_URL: 'https://oauth2.googleapis.com/token',
    GOOGLE_USERINFO_URL: 'https://openidconnect.googleapis.com/v1/userinfo',
    KAKAO_CLIENT_ID: 'test-kakao-id',
    KAKAO_CLIENT_SECRET: 'test-kakao-secret',
    KAKAO_CALLBACK_URL: 'http://localhost:3000/api/v1/auth/social/kakao/callback',
    KAKAO_AUTHORIZE_URL: 'https://kauth.kakao.com/oauth/authorize',
    KAKAO_TOKEN_URL: 'https://kauth.kakao.com/oauth/token',
    KAKAO_USERINFO_URL: 'https://kapi.kakao.com/v2/user/me',
    NAVER_CLIENT_ID: 'test-naver-id',
    NAVER_CLIENT_SECRET: 'test-naver-secret',
    NAVER_CALLBACK_URL: 'http://localhost:3000/api/v1/auth/social/naver/callback',
    NAVER_AUTHORIZE_URL: 'https://nid.naver.com/oauth2.0/authorize',
    NAVER_TOKEN_URL: 'https://nid.naver.com/oauth2.0/token',
    NAVER_USERINFO_URL: 'https://openapi.naver.com/v1/nid/me',
  });
});

let profile: { sub: string; email?: string; email_verified?: boolean; name?: string };
// 토큰 교환 때 받은 code_verifier (PKCE 확인용)
let lastVerifier: string | null;
let kakaoProfile: {
  id?: number;
  kakao_account?: {
    email?: string;
    is_email_valid?: boolean;
    is_email_verified?: boolean;
    name?: string;
    profile?: { nickname?: string };
  };
};
// 카카오 토큰 요청 본문
let lastKakaoTokenBody: URLSearchParams;
let naverProfile: {
  resultcode?: string;
  response?: { id?: string; email?: string; name?: string; nickname?: string };
};
let lastNaverTokenBody: URLSearchParams;

function randomIp() {
  return `10.${randomInt(256)}.${randomInt(256)}.${randomInt(256)}`;
}

function cookieValue(res: { headers: Record<string, unknown> }, name: string) {
  const cookies = (res.headers['set-cookie'] as string[] | undefined) ?? [];
  return cookies.find((c) => c.startsWith(`${name}=`))?.split(';')[0];
}

describe('소셜 로그인 (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let redis: RedisService;
  // 웹으로 돌려보내는 주소의 앞부분
  let WEB: string;
  const emails: string[] = [];
  const subs: string[] = [];
  const realFetch = globalThis.fetch;

  function http(method: 'get' | 'post' | 'delete', path: string, ip = randomIp()) {
    return request(app.getHttpServer() as App)
      [method](`/api/v1/auth${path}`)
      .set('X-Forwarded-For', ip);
  }

  // 로그인 시작 → 제공자에서 돌아온 콜백까지 진행하고 웹으로 보낸 주소를 돌려준다
  async function socialLogin(provider: 'google' | 'kakao' | 'naver' = 'google') {
    const start = await http('get', `/social/${provider}`).expect(302);
    const authorize = new URL(start.headers.location as string);
    const state = authorize.searchParams.get('state')!;
    const cookie = cookieValue(start, 'oauth_state')!;
    const res = await http('get', `/social/${provider}/callback?code=provider-code&state=${state}`)
      .set('Cookie', cookie)
      .expect(302);
    return { location: new URL(res.headers.location as string), authorize };
  }

  function newGoogleProfile(extra: Partial<typeof profile> = {}) {
    const sub = `google-${randomUUID()}`;
    subs.push(sub);
    profile = { sub, name: '구글사용자', ...extra };
    return sub;
  }

  // 대표 가입(로컬) 후 사용자 id를 돌려준다
  // 로컬 대표 가입. 사용자 id와 액세스 토큰을 돌려준다
  async function newOwner(email = `owner-${randomUUID()}@example.com`) {
    emails.push(email);
    const res = await http('post', '/signup')
      .send({
        email,
        password: 'password1234',
        name: '김대표',
        company: {
          name: '테스트렌탈',
          companyType: 'INDIVIDUAL',
          businessRegistrationNo: '1234567890',
          representativeName: '김대표',
          zonecode: '06236',
          address: '서울 강남구 테헤란로 1',
        },
      })
      .expect(201);
    const user = await prisma.user.findFirstOrThrow({ where: { email } });
    return { userId: user.id, accessToken: res.body.accessToken as string };
  }

  // 처음 보는 구글 계정으로 로그인해 가입 티켓을 받는다
  async function signupTicket(extra: Partial<typeof profile> = {}) {
    const sub = newGoogleProfile(extra);
    const { location } = await socialLogin();
    expect(location.pathname).toBe('/signup/social');
    return { sub, ticket: location.searchParams.get('ticket')! };
  }

  function socialSignupBody(ticket: string) {
    return {
      ticket,
      name: '소셜대표',
      phone: '01012345678',
      company: {
        name: '소셜렌탈',
        companyType: 'CORPORATION',
        businessRegistrationNo: '1234567890',
        representativeName: '소셜대표',
        zonecode: '06236',
        address: '서울 강남구 테헤란로 1',
      },
    };
  }

  // 연결 기능이 아직 없어서 GOOGLE 계정을 DB에 직접 넣는다
  function linkGoogle(userId: string, sub: string) {
    return prisma.account.create({ data: { provider: 'GOOGLE', providerUserId: sub, userId } });
  }

  beforeAll(async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (url === 'https://oauth2.googleapis.com/token') {
        lastVerifier = new URLSearchParams(init?.body as URLSearchParams).get('code_verifier');
        return Response.json({ access_token: 'google-access-token' });
      }
      if (url === 'https://openidconnect.googleapis.com/v1/userinfo') return Response.json(profile);
      if (url === 'https://kauth.kakao.com/oauth/token') {
        lastKakaoTokenBody = new URLSearchParams(init?.body as URLSearchParams);
        return Response.json({ access_token: 'kakao-access-token' });
      }
      if (url === 'https://kapi.kakao.com/v2/user/me') return Response.json(kakaoProfile);
      if (url === 'https://nid.naver.com/oauth2.0/token') {
        lastNaverTokenBody = new URLSearchParams(init?.body as URLSearchParams);
        return Response.json({ access_token: 'naver-access-token' });
      }
      if (url === 'https://openapi.naver.com/v1/nid/me') return Response.json(naverProfile);
      return realFetch(input, init);
    });

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await listenLocal(app);
    prisma = app.get(PrismaService);
    redis = app.get(RedisService);
    WEB = app.get(ConfigService).getOrThrow<string>('WEB_URL');
  });

  afterAll(async () => {
    // 소셜 가입 사용자는 이메일이 없을 수 있어 소셜 ID로도 찾는다
    const users = await prisma.user.findMany({
      where: { OR: [{ email: { in: emails } }, { accounts: { some: { providerUserId: { in: subs } } } }] },
      select: { id: true },
    });
    const userIds = users.map((u) => u.id);
    const members = await prisma.companyMember.findMany({
      where: { userId: { in: userIds } },
      select: { companyId: true },
    });
    await prisma.companyMember.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.company.deleteMany({ where: { id: { in: members.map((m) => m.companyId) } } });
    await prisma.account.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await app.close();
    vi.restoreAllMocks();
  });

  it('로그인 시작: state 쿠키를 심고 PKCE와 함께 구글로 보낸다', async () => {
    const res = await http('get', '/social/google').expect(302);
    const url = new URL(res.headers.location as string);
    expect(url.origin + url.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    expect(url.searchParams.get('client_id')).toBe('test-client-id');
    expect(url.searchParams.get('redirect_uri')).toBe('http://localhost:3000/api/v1/auth/social/google/callback');
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');

    const cookie = (res.headers['set-cookie'] as unknown as string[]).find((c) => c.startsWith('oauth_state='));
    expect(cookie).toContain(`oauth_state=${url.searchParams.get('state')}`);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
  });

  it('구글 프로필에 sub가 없으면 로그인되지 않는다', async () => {
    profile = { sub: '', email: `nosub-${randomUUID()}@gmail.com`, email_verified: true };
    const { location } = await socialLogin();
    expect(location.href).toBe(`${WEB}/login?error=social_failed`);
  });

  it('설정하지 않은 제공자는 404', async () => {
    await http('get', '/social/apple').expect(404);
  });

  it('처음 보는 구글 계정: DB에는 아무것도 만들지 않고 가입 티켓만 만든다', async () => {
    const sub = newGoogleProfile({ email: `new-${randomUUID()}@gmail.com`, email_verified: true });
    const { location, authorize } = await socialLogin();

    expect(location.origin + location.pathname).toBe(`${WEB}/signup/social`);
    const ticket = location.searchParams.get('ticket')!;
    const saved = await redis.get(`social:signup:${createHash('sha256').update(ticket).digest('hex')}`);
    expect(JSON.parse(saved!)).toMatchObject({ provider: 'GOOGLE', providerUserId: sub, emailVerified: true });
    expect(await prisma.account.count({ where: { providerUserId: sub } })).toBe(0);

    // 토큰 교환에 보낸 code_verifier가 로그인 시작 때의 code_challenge와 맞는다
    expect(createHash('sha256').update(lastVerifier!).digest('base64url')).toBe(
      authorize.searchParams.get('code_challenge'),
    );
  });

  it('state가 쿠키와 다르거나, 쿠키가 없거나, 재사용되면 로그인되지 않는다', async () => {
    newGoogleProfile();
    const failed = `${WEB}/login?error=social_failed`;

    const start = await http('get', '/social/google').expect(302);
    const state = new URL(start.headers.location as string).searchParams.get('state')!;
    const cookie = cookieValue(start, 'oauth_state')!;

    // 다른 브라우저(쿠키 없음)
    let res = await http('get', `/social/google/callback?code=c&state=${state}`).expect(302);
    expect(res.headers.location).toBe(failed);
    // 쿠키와 다른 state
    res = await http('get', `/social/google/callback?code=c&state=other`).set('Cookie', cookie).expect(302);
    expect(res.headers.location).toBe(failed);
    // 정상 1회
    res = await http('get', `/social/google/callback?code=c&state=${state}`).set('Cookie', cookie).expect(302);
    expect(res.headers.location).not.toBe(failed);
    // 같은 state 재사용
    res = await http('get', `/social/google/callback?code=c&state=${state}`).set('Cookie', cookie).expect(302);
    expect(res.headers.location).toBe(failed);
  });

  it('가입된 구글 계정: 로그인 코드를 받고, 코드는 한 번만 토큰으로 바뀐다', async () => {
    const { userId } = await newOwner();
    await linkGoogle(userId, newGoogleProfile());
    const { location } = await socialLogin();

    expect(location.origin + location.pathname).toBe(`${WEB}/auth/social/callback`);
    const code = location.searchParams.get('code')!;

    const res = await http('post', '/social/exchange').send({ code }).expect(200);
    expect(res.body).toEqual({ accessToken: expect.any(String) });
    expect(cookieValue(res, 'refresh_token')).toBeDefined();
    const me = await http('get', '/me').set('Authorization', `Bearer ${res.body.accessToken}`).expect(200);
    expect(me.body.id).toBe(userId);

    await http('post', '/social/exchange').send({ code }).expect(401);
  });

  it('제공자가 확인한 이메일이 이미 가입돼 있으면 막고 안내한다 (자동 연결하지 않음)', async () => {
    const email = `local-${randomUUID()}@gmail.com`;
    await newOwner(email);
    const sub = newGoogleProfile({ email: email.toUpperCase(), email_verified: true });
    const { location } = await socialLogin();

    expect(location.href).toBe(`${WEB}/login?error=email_exists`);
    expect(await prisma.account.count({ where: { providerUserId: sub } })).toBe(0);
  });

  it('확인되지 않은 이메일은 기존 계정과 비교하지 않는다', async () => {
    const email = `local-${randomUUID()}@gmail.com`;
    await newOwner(email);
    newGoogleProfile({ email, email_verified: false });
    const { location } = await socialLogin();

    expect(location.pathname).toBe('/signup/social');
  });

  it('같은 이메일의 로컬 계정에 구글이 연결돼 있으면 안내 없이 바로 로그인된다', async () => {
    const email = `linked-${randomUUID()}@gmail.com`;
    const { userId } = await newOwner(email);
    await linkGoogle(userId, newGoogleProfile({ email, email_verified: true }));
    const { location } = await socialLogin();

    expect(location.pathname).toBe('/auth/social/callback');
    const res = await http('post', '/social/exchange')
      .send({ code: location.searchParams.get('code') })
      .expect(200);
    const me = await http('get', '/me').set('Authorization', `Bearer ${res.body.accessToken}`).expect(200);
    expect(me.body.id).toBe(userId);
  });

  it('정지된 사용자는 소셜로도 로그인할 수 없다', async () => {
    const { userId } = await newOwner();
    await linkGoogle(userId, newGoogleProfile());
    await prisma.user.update({ where: { id: userId }, data: { status: 'SUSPENDED' } });
    const { location } = await socialLogin();

    expect(location.href).toBe(`${WEB}/login?error=account_unavailable`);
  });
  describe('소셜 가입 완료', () => {
    it('가입 티켓으로 입력 화면을 미리 채울 프로필을 받는다 (확인된 이메일만)', async () => {
      const email = `prefill-${randomUUID()}@gmail.com`;
      const verified = await signupTicket({ email, email_verified: true, name: '홍길동' });
      const res = await http('post', '/social/signup/prefill').send({ ticket: verified.ticket }).expect(200);
      expect(res.body).toEqual({ provider: 'GOOGLE', name: '홍길동', email });

      const unverified = await signupTicket({ email: `u-${randomUUID()}@gmail.com`, email_verified: false });
      const res2 = await http('post', '/social/signup/prefill').send({ ticket: unverified.ticket }).expect(200);
      expect(res2.body.email).toBeNull();
    });

    it('정보를 입력하면 계정·회사·OWNER가 생기고 로그인된다. 이후 같은 구글 계정은 바로 로그인', async () => {
      const email = `social-${randomUUID()}@gmail.com`;
      const { sub, ticket } = await signupTicket({ email, email_verified: true });

      const res = await http('post', '/social/signup').send(socialSignupBody(ticket)).expect(201);
      expect(res.body).toEqual({ accessToken: expect.any(String) });
      expect(cookieValue(res, 'refresh_token')).toBeDefined();
      const me = await http('get', '/me').set('Authorization', `Bearer ${res.body.accessToken}`).expect(200);
      expect(me.body).toMatchObject({
        name: '소셜대표',
        email,
        memberships: [{ company: { name: '소셜렌탈' }, role: 'OWNER' }],
      });
      const account = await prisma.account.findFirstOrThrow({ where: { providerUserId: sub } });
      expect(account).toMatchObject({ provider: 'GOOGLE', passwordHash: null });

      // 쓴 티켓은 다시 못 쓴다
      await http('post', '/social/signup').send(socialSignupBody(ticket)).expect(401);
      // 다음 로그인은 입력 없이 바로
      const { location } = await socialLogin();
      expect(location.pathname).toBe('/auth/social/callback');
    });

    it('소셜로 가입한 이메일로는 로컬 가입할 수 없다 (대소문자 무관, 409)', async () => {
      const email = `social-local-${randomUUID()}@gmail.com`;
      emails.push(email);
      const { ticket } = await signupTicket({ email, email_verified: true });
      await http('post', '/social/signup').send(socialSignupBody(ticket)).expect(201);

      const { ticket: _t, ...profileInput } = socialSignupBody(ticket);
      await http('post', '/signup')
        .send({ ...profileInput, email: email.toUpperCase(), password: 'password1234' })
        .expect(409);
      expect(await prisma.user.count({ where: { email: { equals: email, mode: 'insensitive' } } })).toBe(1);
    });

    it('확인되지 않은 이메일은 저장하지 않는다', async () => {
      const { sub, ticket } = await signupTicket({ email: `u-${randomUUID()}@gmail.com`, email_verified: false });
      await http('post', '/social/signup').send(socialSignupBody(ticket)).expect(201);
      const user = await prisma.user.findFirstOrThrow({ where: { accounts: { some: { providerUserId: sub } } } });
      expect(user.email).toBeNull();
    });

    it('없는 티켓은 401', async () => {
      await http('post', '/social/signup/prefill').send({ ticket: 'nope' }).expect(401);
      await http('post', '/social/signup').send(socialSignupBody('nope')).expect(401);
    });

    it('입력이 잘못되면 400이고, 티켓은 남아서 다시 시도할 수 있다', async () => {
      const { ticket } = await signupTicket();
      await http('post', '/social/signup').send({ ticket, name: '소셜대표' }).expect(400);
      // 이메일은 받지 않는다
      await http('post', '/social/signup')
        .send({ ...socialSignupBody(ticket), email: 'x@example.com' })
        .expect(400);
      await http('post', '/social/signup').send(socialSignupBody(ticket)).expect(201);
    });

    it('같은 구글 계정의 티켓 두 개로 가입하면 두 번째는 409', async () => {
      const first = await signupTicket();
      // 같은 sub로 로그인을 한 번 더 해서 두 번째 티켓을 받는다
      const { location } = await socialLogin();
      const second = location.searchParams.get('ticket')!;
      expect(second).not.toBe(first.ticket);

      await http('post', '/social/signup').send(socialSignupBody(first.ticket)).expect(201);
      await http('post', '/social/signup').send(socialSignupBody(second)).expect(409);
      expect(await prisma.account.count({ where: { providerUserId: first.sub } })).toBe(1);
    });

    it('티켓을 받은 뒤 같은 이메일로 가입한 사람이 있으면 409', async () => {
      const email = `race-${randomUUID()}@gmail.com`;
      const { sub, ticket } = await signupTicket({ email, email_verified: true });
      await newOwner(email);

      await http('post', '/social/signup').send(socialSignupBody(ticket)).expect(409);
      expect(await prisma.account.count({ where: { providerUserId: sub } })).toBe(0);
    });

    it('같은 IP는 10분에 5회까지만 가입을 시도할 수 있다 (429)', async () => {
      const ip = randomIp();
      for (let i = 0; i < 5; i++) {
        await http('post', '/social/signup', ip).send({}).expect(400);
      }
      await http('post', '/social/signup', ip).send({}).expect(429);
    });
  });
  describe('카카오', () => {
    function newKakaoProfile(account: NonNullable<typeof kakaoProfile.kakao_account> = {}) {
      const id = randomInt(1, 2 ** 47);
      subs.push(String(id));
      kakaoProfile = { id, kakao_account: { profile: { nickname: '카카오닉' }, ...account } };
      return String(id);
    }

    it('로그인 시작: state와 함께 카카오로 보낸다 (PKCE 없음)', async () => {
      const res = await http('get', '/social/kakao').expect(302);
      const url = new URL(res.headers.location as string);
      expect(url.origin + url.pathname).toBe('https://kauth.kakao.com/oauth/authorize');
      expect(url.searchParams.get('client_id')).toBe('test-kakao-id');
      expect(url.searchParams.get('response_type')).toBe('code');
      expect(url.searchParams.get('redirect_uri')).toBe('http://localhost:3000/api/v1/auth/social/kakao/callback');
      expect(url.searchParams.get('state')).toBeTruthy();
      expect(url.searchParams.has('code_challenge')).toBe(false);
      expect(cookieValue(res, 'oauth_state')).toBeDefined();
    });

    it('이메일 동의가 없어도 가입 티켓을 받고, 이메일 없이 가입된다. 다음엔 바로 로그인', async () => {
      const id = newKakaoProfile();
      const { location } = await socialLogin('kakao');
      expect(location.pathname).toBe('/signup/social');
      // 토큰 요청에 시크릿은 보내고 PKCE 값은 보내지 않는다
      expect(lastKakaoTokenBody.get('client_secret')).toBe('test-kakao-secret');
      expect(lastKakaoTokenBody.has('code_verifier')).toBe(false);

      const ticket = location.searchParams.get('ticket')!;
      const prefill = await http('post', '/social/signup/prefill').send({ ticket }).expect(200);
      expect(prefill.body).toEqual({ provider: 'KAKAO', name: '카카오닉', email: null });

      await http('post', '/social/signup').send(socialSignupBody(ticket)).expect(201);
      const user = await prisma.user.findFirstOrThrow({
        where: { accounts: { some: { provider: 'KAKAO', providerUserId: id } } },
      });
      expect(user.email).toBeNull();

      const again = await socialLogin('kakao');
      expect(again.location.pathname).toBe('/auth/social/callback');
    });

    it('카카오 계정 이름 동의가 있으면 닉네임보다 이름을 쓴다', async () => {
      newKakaoProfile({ name: '김카카오' });
      const { location } = await socialLogin('kakao');
      const ticket = location.searchParams.get('ticket')!;
      const prefill = await http('post', '/social/signup/prefill').send({ ticket }).expect(200);
      expect(prefill.body.name).toBe('김카카오');
    });

    it('유효하고 인증된 이메일이 이미 가입돼 있으면 막고 안내한다', async () => {
      const email = `local-${randomUUID()}@kakao.com`;
      await newOwner(email);
      newKakaoProfile({ email, is_email_valid: true, is_email_verified: true });
      const { location } = await socialLogin('kakao');
      expect(location.href).toBe(`${WEB}/login?error=email_exists`);
    });

    it('인증되지 않았거나 유효하지 않은 이메일은 비교하지도 저장하지도 않는다', async () => {
      const email = `local-${randomUUID()}@kakao.com`;
      await newOwner(email);
      for (const flags of [
        { is_email_valid: true, is_email_verified: false },
        { is_email_valid: false, is_email_verified: true },
      ]) {
        newKakaoProfile({ email, ...flags });
        const { location } = await socialLogin('kakao');
        expect(location.pathname).toBe('/signup/social');
        const ticket = location.searchParams.get('ticket')!;
        const prefill = await http('post', '/social/signup/prefill').send({ ticket }).expect(200);
        expect(prefill.body.email).toBeNull();
      }
    });

    it('카카오 프로필에 id가 없으면 로그인되지 않는다', async () => {
      kakaoProfile = { kakao_account: {} };
      const { location } = await socialLogin('kakao');
      expect(location.href).toBe(`${WEB}/login?error=social_failed`);
    });
  });
  describe('네이버', () => {
    function newNaverProfile(response: NonNullable<typeof naverProfile.response> = {}) {
      const id = `naver-${randomUUID()}`;
      subs.push(id);
      naverProfile = { resultcode: '00', response: { id, nickname: '네이버닉', ...response } };
      return id;
    }

    it('로그인 시작: state와 함께 네이버로 보내고, 토큰 요청에도 state를 보낸다 (PKCE 없음)', async () => {
      const res = await http('get', '/social/naver').expect(302);
      const url = new URL(res.headers.location as string);
      expect(url.origin + url.pathname).toBe('https://nid.naver.com/oauth2.0/authorize');
      expect(url.searchParams.get('client_id')).toBe('test-naver-id');
      expect(url.searchParams.get('redirect_uri')).toBe('http://localhost:3000/api/v1/auth/social/naver/callback');
      expect(url.searchParams.has('code_challenge')).toBe(false);

      newNaverProfile();
      const { location, authorize } = await socialLogin('naver');
      expect(location.pathname).toBe('/signup/social');
      expect(lastNaverTokenBody.get('state')).toBe(authorize.searchParams.get('state'));
      expect(lastNaverTokenBody.get('client_secret')).toBe('test-naver-secret');
      expect(lastNaverTokenBody.has('code_verifier')).toBe(false);
    });

    it('가입 후 다음 로그인은 바로 된다. @naver.com 이메일은 저장된다', async () => {
      const email = `n${randomUUID().slice(0, 8)}@naver.com`;
      emails.push(email);
      const id = newNaverProfile({ email, name: '김네이버' });
      const { location } = await socialLogin('naver');
      const ticket = location.searchParams.get('ticket')!;
      const prefill = await http('post', '/social/signup/prefill').send({ ticket }).expect(200);
      expect(prefill.body).toEqual({ provider: 'NAVER', name: '김네이버', email });

      await http('post', '/social/signup').send(socialSignupBody(ticket)).expect(201);
      const user = await prisma.user.findFirstOrThrow({
        where: { accounts: { some: { provider: 'NAVER', providerUserId: id } } },
      });
      expect(user.email).toBe(email);

      const again = await socialLogin('naver');
      expect(again.location.pathname).toBe('/auth/social/callback');
    });

    it('@naver.com 이메일이 이미 가입돼 있으면 막고 안내한다', async () => {
      const email = `n${randomUUID().slice(0, 8)}@naver.com`;
      await newOwner(email);
      newNaverProfile({ email });
      const { location } = await socialLogin('naver');
      expect(location.href).toBe(`${WEB}/login?error=email_exists`);
    });

    it('외부 메일 주소는 확인 여부를 알 수 없어 비교하지도 저장하지도 않는다', async () => {
      const email = `local-${randomUUID()}@gmail.com`;
      await newOwner(email);
      newNaverProfile({ email });
      const { location } = await socialLogin('naver');
      expect(location.pathname).toBe('/signup/social');
      const ticket = location.searchParams.get('ticket')!;
      const prefill = await http('post', '/social/signup/prefill').send({ ticket }).expect(200);
      expect(prefill.body.email).toBeNull();
    });

    it('resultcode가 00이 아니거나 id가 없으면 로그인되지 않는다', async () => {
      for (const p of [{ resultcode: '024' }, { resultcode: '00', response: {} }]) {
        naverProfile = p;
        const { location } = await socialLogin('naver');
        expect(location.href).toBe(`${WEB}/login?error=social_failed`);
      }
    });
  });
  describe('소셜 계정 연결·해제', () => {
    // 로그인한 사용자로 연결을 시작해 구글 콜백까지 진행하고 웹으로 보낸 주소를 돌려준다
    async function linkWithGoogle(accessToken: string) {
      const start = await http('post', '/social/google/link').set('Authorization', `Bearer ${accessToken}`).expect(200);
      const authorize = new URL(start.body.url as string);
      const state = authorize.searchParams.get('state')!;
      const cookie = cookieValue(start, 'oauth_state')!;
      const res = await http('get', `/social/google/callback?code=provider-code&state=${state}`)
        .set('Cookie', cookie)
        .expect(302);
      return new URL(res.headers.location as string);
    }

    function loginMethods(accessToken: string) {
      return http('get', '/me/accounts').set('Authorization', `Bearer ${accessToken}`).expect(200);
    }

    it('로컬 계정에 같은 이메일의 구글을 연결하면, 이후 구글 로그인은 그 사용자로 된다', async () => {
      const email = `link-${randomUUID()}@gmail.com`;
      const { userId, accessToken } = await newOwner(email);
      const sub = newGoogleProfile({ email, email_verified: true });

      const location = await linkWithGoogle(accessToken);
      expect(location.href).toBe(`${WEB}/settings/accounts?linked=google`);
      const methods = await loginMethods(accessToken);
      expect(methods.body.map((m: { provider: string }) => m.provider)).toEqual(['LOCAL', 'GOOGLE']);

      const { location: login } = await socialLogin();
      expect(login.pathname).toBe('/auth/social/callback');
      const exchanged = await http('post', '/social/exchange')
        .send({ code: login.searchParams.get('code') })
        .expect(200);
      const me = await http('get', '/me').set('Authorization', `Bearer ${exchanged.body.accessToken}`).expect(200);
      expect(me.body.id).toBe(userId);
      expect(await prisma.account.count({ where: { providerUserId: sub } })).toBe(1);
    });

    it('이미 연결된 같은 구글 계정을 다시 연결하면 그대로 성공', async () => {
      const { accessToken } = await newOwner();
      newGoogleProfile();
      await linkWithGoogle(accessToken);
      const again = await linkWithGoogle(accessToken);
      expect(again.searchParams.get('linked')).toBe('google');
    });

    it('다른 사용자에 연결된 구글 계정은 연결할 수 없다 (account_in_use)', async () => {
      const other = await newOwner();
      const sub = newGoogleProfile();
      await linkGoogle(other.userId, sub);
      const { accessToken } = await newOwner();

      const location = await linkWithGoogle(accessToken);
      expect(location.href).toBe(`${WEB}/settings/accounts?error=account_in_use`);
    });

    it('구글이 이미 연결돼 있으면 다른 구글 계정은 연결할 수 없다 (already_linked)', async () => {
      const { accessToken } = await newOwner();
      newGoogleProfile();
      await linkWithGoogle(accessToken);
      newGoogleProfile();
      const location = await linkWithGoogle(accessToken);
      expect(location.href).toBe(`${WEB}/settings/accounts?error=already_linked`);
    });

    it('제공자 응답이 이상하면 설정 화면으로 link_failed', async () => {
      const { accessToken } = await newOwner();
      profile = { sub: '' };
      const location = await linkWithGoogle(accessToken);
      expect(location.href).toBe(`${WEB}/settings/accounts?error=link_failed`);
    });

    it('로그인하지 않으면 연결 시작·해제·목록 모두 401', async () => {
      await http('post', '/social/google/link').expect(401);
      await http('delete', '/social/google/link').expect(401);
      await http('get', '/me/accounts').expect(401);
    });

    it('다른 브라우저(state 쿠키 없음)에서 돌아온 연결은 받지 않는다', async () => {
      const { userId, accessToken } = await newOwner();
      newGoogleProfile();
      const start = await http('post', '/social/google/link').set('Authorization', `Bearer ${accessToken}`).expect(200);
      const state = new URL(start.body.url as string).searchParams.get('state')!;
      const res = await http('get', `/social/google/callback?code=provider-code&state=${state}`).expect(302);
      expect(res.headers.location).toBe(`${WEB}/login?error=social_failed`);
      expect(await prisma.account.count({ where: { userId } })).toBe(1);
    });

    it('연결 도중 로그아웃하면 진행 중이던 연결은 끝까지 가지 않는다', async () => {
      const { userId, accessToken } = await newOwner();
      newGoogleProfile();
      const start = await http('post', '/social/google/link').set('Authorization', `Bearer ${accessToken}`).expect(200);
      const state = new URL(start.body.url as string).searchParams.get('state')!;

      // 로그아웃은 state 쿠키를 지운다 (브라우저는 이 응답으로 쿠키를 버린다)
      const logout = await http('post', '/logout').set('Cookie', cookieValue(start, 'oauth_state')!).expect(204);
      const cleared = (logout.headers['set-cookie'] as unknown as string[]).find((c) => c.startsWith('oauth_state='));
      expect(cleared).toContain('oauth_state=;');
      expect(cleared).toContain('Path=/api/v1/auth/social');

      const res = await http('get', `/social/google/callback?code=provider-code&state=${state}`).expect(302);
      expect(res.headers.location).toBe(`${WEB}/login?error=social_failed`);
      expect(await prisma.account.count({ where: { userId } })).toBe(1);
    });

    it('연결을 해제하면 그 구글로는 더 이상 로그인되지 않는다. 마지막 수단은 해제할 수 없다 (409)', async () => {
      const { accessToken } = await newOwner();
      newGoogleProfile();
      await linkWithGoogle(accessToken);

      await http('delete', '/social/google/link').set('Authorization', `Bearer ${accessToken}`).expect(204);
      const methods = await loginMethods(accessToken);
      expect(methods.body.map((m: { provider: string }) => m.provider)).toEqual(['LOCAL']);
      const { location } = await socialLogin();
      expect(location.pathname).toBe('/signup/social');

      // 연결되지 않은 수단은 404
      await http('delete', '/social/google/link').set('Authorization', `Bearer ${accessToken}`).expect(404);
    });

    it('소셜로만 가입한 사용자는 그 소셜 계정을 해제할 수 없다 (409)', async () => {
      const { ticket } = await signupTicket();
      const res = await http('post', '/social/signup').send(socialSignupBody(ticket)).expect(201);
      await http('delete', '/social/google/link').set('Authorization', `Bearer ${res.body.accessToken}`).expect(409);
    });
  });
});
