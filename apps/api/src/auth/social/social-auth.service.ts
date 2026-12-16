import { ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, randomBytes } from 'node:crypto';
import { PrismaService } from '../../prisma/prisma.service.js';
import { RedisService } from '../../redis/redis.service.js';
import { AuthService } from '../auth.service.js';
import { TokenService } from '../token.service.js';
import { GoogleProvider } from './google.provider.js';
import { SocialProfile, SocialProvider } from './social-provider.interface.js';

// state: 로그인 화면에 머무는 시간. 가입 티켓: 정보 입력을 마칠 시간
export const STATE_TTL = 600;
const SIGNUP_TICKET_TTL = 1800;

// 웹으로 돌려보낼 때 쓰는 오류 코드
type SocialError = 'social_failed' | 'email_exists' | 'account_unavailable';

function randomToken() {
  return randomBytes(32).toString('base64url');
}

// Redis에는 원문이 아니라 해시를 키로 둔다
function key(prefix: string, token: string) {
  return `${prefix}:${createHash('sha256').update(token).digest('hex')}`;
}

@Injectable()
export class SocialAuthService {
  private readonly logger = new Logger(SocialAuthService.name);
  // 주소의 제공자 이름(google 등) → 제공자. 클라이언트 ID가 설정된 제공자만 둔다
  private readonly providers = new Map<string, SocialProvider>();
  private readonly webUrl: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly tokens: TokenService,
    private readonly auth: AuthService,
    config: ConfigService,
  ) {
    this.webUrl = config.getOrThrow<string>('WEB_URL');
    const apiUrl = config.getOrThrow<string>('API_URL');
    const callbackUrl = (name: string) => `${apiUrl}/api/v1/auth/social/${name}/callback`;

    if (config.get<string>('GOOGLE_CLIENT_ID')) {
      this.providers.set('google', new GoogleProvider(config, callbackUrl('google')));
    }
  }

  // 제공자 로그인 주소와, 브라우저 쿠키에 묶을 state를 만든다
  async start(name: string): Promise<{ url: string; state: string }> {
    const provider = this.providers.get(name);
    if (!provider) throw new NotFoundException('지원하지 않는 로그인 방식입니다');

    const state = randomToken();
    const codeVerifier = randomToken();
    await this.redis.set(key('oauth:state', state), JSON.stringify({ name, codeVerifier }), 'EX', STATE_TTL);
    const codeChallenge = createHash('sha256').update(codeVerifier).digest('base64url');
    return { url: provider.authorizeUrl(state, codeChallenge), state };
  }

  // 제공자 콜백을 처리하고 웹으로 돌려보낼 주소를 준다. 실패해도 예외 대신 오류 주소를 준다
  async callback(name: string, code?: string, state?: string, cookieState?: string): Promise<string> {
    try {
      const provider = this.providers.get(name);
      // 다른 브라우저에서 시작한 로그인(쿠키 없음)이나 재사용된 state는 받지 않는다
      if (!provider || !code || !state || state !== cookieState) return this.fail('social_failed');
      const saved = await this.redis.getdel(key('oauth:state', state));
      if (!saved) return this.fail('social_failed');
      const { name: savedName, codeVerifier } = JSON.parse(saved) as { name: string; codeVerifier: string };
      if (savedName !== name) return this.fail('social_failed');

      const profile = await provider.fetchProfile(code, codeVerifier);
      return await this.resolve(profile);
    } catch (e) {
      this.logger.warn(`소셜 로그인 실패 (${name}): ${(e as Error).message}`);
      return this.fail('social_failed');
    }
  }

  // 가입된 소셜 계정이면 로그인 코드를, 처음 보는 계정이면 가입 티켓을 준다
  private async resolve(profile: SocialProfile): Promise<string> {
    // 반드시 (제공자, 제공자 ID)를 먼저 본다. 같은 이메일의 계정에 이미 연결된 소셜 계정은 이메일 검사 없이 로그인된다
    const account = await this.prisma.account.findUnique({
      where: {
        provider_providerUserId: { provider: profile.provider, providerUserId: profile.providerUserId },
      },
    });
    if (account) {
      try {
        await this.auth.assertCanSignIn(account.userId);
      } catch (e) {
        if (e instanceof ForbiddenException) return this.fail('account_unavailable');
        throw e;
      }
      await this.prisma.account.update({ where: { id: account.id }, data: { lastLoginAt: new Date() } });
      const loginCode = await this.tokens.issueLoginCode(account.userId);
      return `${this.webUrl}/auth/social/callback?code=${loginCode}`;
    }

    // 이메일이 같아도 자동 연결하지 않는다. 제공자가 확인한 이메일이 이미 가입돼 있으면 원래 방법으로 로그인하게 한다
    if (profile.emailVerified && profile.email) {
      const existing = await this.prisma.user.findFirst({
        where: { email: { equals: profile.email, mode: 'insensitive' }, status: { not: 'WITHDRAWN' } },
        select: { id: true },
      });
      if (existing) return this.fail('email_exists');
    }

    // 가입을 마치기 전에는 DB에 아무것도 만들지 않는다
    const ticket = randomToken();
    await this.redis.set(key('social:signup', ticket), JSON.stringify(profile), 'EX', SIGNUP_TICKET_TTL);
    return `${this.webUrl}/signup/social?ticket=${ticket}`;
  }

  private fail(error: SocialError): string {
    return `${this.webUrl}/login?error=${error}`;
  }
}
