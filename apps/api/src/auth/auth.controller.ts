import { Body, Controller, Get, HttpCode, Post, Req, Res, UnauthorizedException, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import type { CookieOptions, Request, Response } from 'express';

import { Public } from '../decorators/public.decorator.js';
import { JsonBodyGuard } from '../guards/json-body.guard.js';
import type { AuthRequest, LoginMethod, MeResult } from '../interfaces/auth.interface.js';
import type { AccessTokenResult } from '../interfaces/jwt.interface.js';
import { InvitationSignupDto } from '../invitations/dto/invitation-signup.dto.js';
import { InvitationsService } from '../invitations/invitations.service.js';
import { oauthStateCookie, refreshTokenCookie, setAuthCookies } from '../utils/cookie.util.js';
import { AuthService } from './auth.service.js';
import { LoginDto } from './dto/login.dto.js';
import { SignupDto } from './dto/signup.dto.js';
import { SocialExchangeDto } from './dto/social-exchange.dto.js';
import { SocialAuthService } from './social/social-auth.service.js';
import { TokenService } from './token.service.js';

// 로그인 CSRF를 막기 위해 본문은 JSON만 받는다
@UseGuards(JsonBodyGuard)
@Controller('auth')
export class AuthController {
  private readonly cookieOptions: CookieOptions;
  private readonly stateCookieOptions: CookieOptions;

  constructor(
    private readonly authService: AuthService,
    private readonly invitations: InvitationsService,
    private readonly tokens: TokenService,
    config: ConfigService,
  ) {
    const isProduction = config.get<string>('NODE_ENV') === 'production';
    this.cookieOptions = refreshTokenCookie.options(isProduction, tokens.refreshTtl);
    this.stateCookieOptions = oauthStateCookie.options(isProduction, SocialAuthService.STATE_TTL);
  }

  // 대표 가입. 직원은 초대 링크로만 가입한다
  // 계정 대량 생성을 막기 위해 IP당 10분에 5회로 제한한다
  @Throttle({ default: { limit: 5, ttl: 600_000 } })
  @Public()
  @Post('signup')
  async signup(@Body() dto: SignupDto, @Res({ passthrough: true }) res: Response): Promise<AccessTokenResult> {
    const tokens = await this.authService.signup(dto);
    return setAuthCookies(res, tokens, this.cookieOptions);
  }

  // 초대받은 사람의 새 계정 가입. 초대받은 이메일로 가입하고 그 회사에 합류한 뒤 바로 로그인시킨다
  @Throttle({ default: { limit: 5, ttl: 600_000 } })
  @Public()
  @Post('signup/invitation')
  async signupByInvitation(
    @Body() dto: InvitationSignupDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AccessTokenResult> {
    const userId = await this.invitations.signup(dto);
    return setAuthCookies(res, await this.tokens.issueTokens(userId), this.cookieOptions);
  }

  // 비밀번호 대입을 막기 위해 IP당 10분에 10회로 제한한다
  @Throttle({ default: { limit: 10, ttl: 600_000 } })
  @Public()
  @Post('login')
  @HttpCode(200)
  async login(@Body() dto: LoginDto, @Res({ passthrough: true }) res: Response): Promise<AccessTokenResult> {
    const tokens = await this.authService.login(dto);
    return setAuthCookies(res, tokens, this.cookieOptions);
  }

  // 소셜 로그인 콜백이 웹에 넘긴 1회용 코드를 토큰으로 바꾼다
  @Public()
  @Post('social/exchange')
  @HttpCode(200)
  async exchange(
    @Body() dto: SocialExchangeDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AccessTokenResult> {
    const tokens = await this.authService.exchangeLoginCode(dto.code);
    return setAuthCookies(res, tokens, this.cookieOptions);
  }

  @Public()
  @Post('refresh')
  @HttpCode(200)
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<AccessTokenResult> {
    const refreshToken = refreshTokenCookie.read(req);
    if (!refreshToken) throw new UnauthorizedException('유효하지 않은 리프레시 토큰입니다');
    const tokens = await this.authService.refresh(refreshToken);

    return setAuthCookies(res, tokens, this.cookieOptions);
  }

  @Public()
  @Post('logout')
  @HttpCode(204)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    const refreshToken = refreshTokenCookie.read(req);
    if (refreshToken) await this.authService.logout(refreshToken);
    refreshTokenCookie.clear(res, this.cookieOptions);
    // 진행 중이던 소셜 로그인·연결도 끊는다. 연결은 사용자가 state에 묶여 있어서,
    // 남겨 두면 같은 브라우저의 다음 사람이 자기 소셜 계정을 로그아웃한 사용자에 붙일 수 있다
    oauthStateCookie.clear(res, this.stateCookieOptions);
  }

  @Get('me')
  me(@Req() req: AuthRequest): Promise<MeResult> {
    return this.authService.me(req.user.id);
  }

  // 연결된 로그인 수단 목록 (설정 화면의 연결·해제용)
  @Get('me/accounts')
  loginMethods(@Req() req: AuthRequest): Promise<LoginMethod[]> {
    return this.authService.loginMethods(req.user.id);
  }
}
