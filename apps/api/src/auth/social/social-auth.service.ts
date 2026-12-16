import {
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type { Tokens } from '../../interfaces/jwt.interface.js';
import type {
  SocialError,
  SocialProfile,
  SocialProvider,
  SocialSignupPrefill,
} from '../../interfaces/social.interface.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { RedisService } from '../../redis/redis.service.js';
import { hashedKey, pkceChallenge, randomToken } from '../../utils/token.util.js';
import { AuthService } from '../auth.service.js';
import { SocialSignupDto } from '../dto/social-signup.dto.js';
import { TokenService } from '../token.service.js';
import { GoogleProvider } from './providers/google.provider.js';
import { KakaoProvider } from './providers/kakao.provider.js';
import { NaverProvider } from './providers/naver.provider.js';

@Injectable()
export class SocialAuthService {
  // state: 로그인 화면에 머무는 시간(초). 가입 티켓: 정보 입력을 마칠 시간(초)
  static readonly STATE_TTL = 600;
  static readonly SIGNUP_TICKET_TTL = 1800;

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
    if (config.get<string>('GOOGLE_CLIENT_ID')) {
      this.providers.set('google', new GoogleProvider(config));
    }
    if (config.get<string>('KAKAO_CLIENT_ID')) {
      this.providers.set('kakao', new KakaoProvider(config));
    }
    if (config.get<string>('NAVER_CLIENT_ID')) {
      this.providers.set('naver', new NaverProvider(config));
    }
  }

  // 제공자 로그인 주소와, 브라우저 쿠키에 묶을 state를 만든다
  async start(name: string): Promise<{ url: string; state: string }> {
    const provider = this.providers.get(name);
    if (!provider) throw new NotFoundException('지원하지 않는 로그인 방식입니다');

    const state = randomToken();
    const codeVerifier = randomToken();
    await this.redis.set(
      hashedKey('oauth:state', state),
      JSON.stringify({ name, codeVerifier }),
      'EX',
      SocialAuthService.STATE_TTL,
    );
    return { url: provider.authorizeUrl(state, pkceChallenge(codeVerifier)), state };
  }

  // 제공자 콜백을 처리하고 웹으로 돌려보낼 주소를 준다. 실패해도 예외 대신 오류 주소를 준다
  async callback(name: string, code?: string, state?: string, cookieState?: string): Promise<string> {
    try {
      const provider = this.providers.get(name);
      // 다른 브라우저에서 시작한 로그인(쿠키 없음)이나 재사용된 state는 받지 않는다
      if (!provider || !code || !state || state !== cookieState) return this.fail('social_failed');
      const saved = await this.redis.getdel(hashedKey('oauth:state', state));
      if (!saved) return this.fail('social_failed');
      const { name: savedName, codeVerifier } = JSON.parse(saved) as { name: string; codeVerifier: string };
      if (savedName !== name) return this.fail('social_failed');

      const profile = await provider.fetchProfile(code, codeVerifier, state);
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
    if (profile.emailVerified && profile.email && (await this.isEmailTaken(profile.email))) {
      return this.fail('email_exists');
    }

    // 가입을 마치기 전에는 DB에 아무것도 만들지 않는다
    const ticket = randomToken();
    await this.redis.set(
      hashedKey('social:signup', ticket),
      JSON.stringify(profile),
      'EX',
      SocialAuthService.SIGNUP_TICKET_TTL,
    );
    return `${this.webUrl}/signup/social?ticket=${ticket}`;
  }

  // 가입 입력 화면을 미리 채울 프로필. 확인되지 않은 이메일은 주지 않는다
  async prefill(ticket: string): Promise<SocialSignupPrefill> {
    const profile = await this.readSignupTicket(ticket);
    return { provider: profile.provider, name: profile.name, email: this.verifiedEmail(profile) };
  }

  // 가입 티켓과 입력 정보로 사용자·소셜 계정·회사·OWNER를 만들고 로그인시킨다
  async completeSignup(dto: SocialSignupDto): Promise<Tokens> {
    const profile = await this.readSignupTicket(dto.ticket);
    // 확인된 이메일만 저장한다. 남의 이메일을 선점해 그 사람의 소셜 가입을 막지 못하게 한다
    const email = this.verifiedEmail(profile);
    // 티켓을 받은 뒤 같은 이메일로 가입한 사람이 있을 수 있어 다시 확인한다
    if (email && (await this.isEmailTaken(email))) {
      throw new ConflictException('이미 가입된 이메일입니다. 원래 방법으로 로그인하세요');
    }

    const userId = await this.auth.createOwner(
      {
        name: dto.name,
        email,
        phone: dto.phone,
        account: { provider: profile.provider, providerUserId: profile.providerUserId },
        company: dto.company,
      },
      '이미 가입된 소셜 계정입니다',
    );
    // 가입에 성공한 뒤에만 지운다. 실패하면 같은 티켓으로 다시 시도할 수 있다
    await this.redis.del(hashedKey('social:signup', dto.ticket));
    return this.tokens.issueTokens(userId);
  }

  private async readSignupTicket(ticket: string): Promise<SocialProfile> {
    const saved = await this.redis.get(hashedKey('social:signup', ticket));
    if (!saved) throw new UnauthorizedException('유효하지 않은 가입 티켓입니다');
    return JSON.parse(saved) as SocialProfile;
  }

  private verifiedEmail(profile: SocialProfile): string | null {
    return profile.emailVerified ? profile.email : null;
  }

  // 탈퇴하지 않은 사용자 중 같은 이메일이 있는지 (대소문자 무시)
  private async isEmailTaken(email: string): Promise<boolean> {
    const existing = await this.prisma.user.findFirst({
      where: { email: { equals: email, mode: 'insensitive' }, status: { not: 'WITHDRAWN' } },
      select: { id: true },
    });
    return existing !== null;
  }

  private fail(error: SocialError): string {
    return `${this.webUrl}/login?error=${error}`;
  }
}
