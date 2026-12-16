import { Body, Controller, Delete, Get, HttpCode, Param, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import type { CookieOptions, Request, Response } from 'express';

import { JsonBodyGuard } from '../../guards/json-body.guard.js';
import { JwtAuthGuard } from '../../guards/jwt-auth.guard.js';
import type { AuthRequest } from '../../interfaces/auth.interface.js';
import type { AccessTokenResult } from '../../interfaces/jwt.interface.js';
import type { SocialSignupPrefill } from '../../interfaces/social.interface.js';
import { oauthStateCookie, refreshTokenCookie, setAuthCookies } from '../../utils/cookie.util.js';
import { SocialSignupDto, SocialTicketDto } from '../dto/social-signup.dto.js';
import { TokenService } from '../token.service.js';
import { SocialAuthService } from './social-auth.service.js';

// 로그인 시작·콜백은 브라우저가 이동하며 부르는 경로라 JSON 대신 리다이렉트로 응답한다
// 소셜 가입도 공격자의 가입 티켓으로 가입·로그인시키지 못하게 본문은 JSON만 받는다
@UseGuards(JsonBodyGuard)
@Controller('auth/social')
export class SocialAuthController {
  private readonly stateCookieOptions: CookieOptions;
  private readonly refreshCookieOptions: CookieOptions;

  constructor(
    private readonly social: SocialAuthService,
    tokens: TokenService,
    config: ConfigService,
  ) {
    const isProduction = config.get<string>('NODE_ENV') === 'production';
    this.stateCookieOptions = oauthStateCookie.options(isProduction, SocialAuthService.STATE_TTL);
    this.refreshCookieOptions = refreshTokenCookie.options(isProduction, tokens.refreshTtl);
  }

  // 소셜 가입 입력 화면을 미리 채울 프로필
  @Post('signup/prefill')
  @HttpCode(200)
  prefill(@Body() dto: SocialTicketDto): Promise<SocialSignupPrefill> {
    return this.social.prefill(dto.ticket);
  }

  // 소셜 가입 완료. 대표 가입과 같이 IP당 10분에 5회로 제한한다
  @Throttle({ default: { limit: 5, ttl: 600_000 } })
  @Post('signup')
  async signup(@Body() dto: SocialSignupDto, @Res({ passthrough: true }) res: Response): Promise<AccessTokenResult> {
    const tokens = await this.social.completeSignup(dto);
    return setAuthCookies(res, tokens, this.refreshCookieOptions);
  }

  // 로그인한 사용자의 소셜 계정 연결을 시작한다. 웹은 받은 주소로 이동한다
  // 이동으로는 액세스 토큰을 보낼 수 없어서 로그인 확인은 여기서 하고, 사용자를 state에 묶어 둔다
  @UseGuards(JwtAuthGuard)
  @Post(':provider/link')
  @HttpCode(200)
  async startLink(
    @Param('provider') provider: string,
    @Req() req: AuthRequest,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ url: string }> {
    const { url, state } = await this.social.start(provider, req.user.id);
    oauthStateCookie.set(res, state, this.stateCookieOptions);
    return { url };
  }

  @UseGuards(JwtAuthGuard)
  @Delete(':provider/link')
  @HttpCode(204)
  unlink(@Param('provider') provider: string, @Req() req: AuthRequest): Promise<void> {
    return this.social.unlink(req.user.id, provider);
  }

  @Get(':provider')
  async start(@Param('provider') provider: string, @Res() res: Response): Promise<void> {
    const { url, state } = await this.social.start(provider);
    oauthStateCookie.set(res, state, this.stateCookieOptions);
    res.redirect(url);
  }

  @Get(':provider/callback')
  async callback(
    @Param('provider') provider: string,
    @Query('code') code: unknown,
    @Query('state') state: unknown,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const cookieState = oauthStateCookie.read(req);
    oauthStateCookie.clear(res, this.stateCookieOptions);
    const target = await this.social.callback(
      provider,
      typeof code === 'string' ? code : undefined,
      typeof state === 'string' ? state : undefined,
      cookieState,
    );
    res.redirect(target);
  }
}
