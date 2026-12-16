import { Controller, Get, Param, Query, Req, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { CookieOptions, Request, Response } from 'express';
import { SocialAuthService, STATE_TTL } from './social-auth.service.js';

const STATE_COOKIE = 'oauth_state';

// 브라우저가 이동하며 부르는 경로라 JSON 대신 리다이렉트로 응답한다
@Controller('auth/social')
export class SocialAuthController {
  private readonly stateCookieOptions: CookieOptions;

  constructor(
    private readonly social: SocialAuthService,
    config: ConfigService,
  ) {
    this.stateCookieOptions = {
      httpOnly: true,
      secure: config.get<string>('NODE_ENV') === 'production',
      // 제공자에서 돌아오는 요청은 다른 사이트에서 시작한 이동이라 Strict면 쿠키가 오지 않는다
      sameSite: 'lax',
      path: '/api/v1/auth/social',
      maxAge: STATE_TTL * 1000,
    };
  }

  @Get(':provider')
  async start(@Param('provider') provider: string, @Res() res: Response): Promise<void> {
    const { url, state } = await this.social.start(provider);
    res.cookie(STATE_COOKIE, state, this.stateCookieOptions);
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
    const cookieState: unknown = req.cookies?.[STATE_COOKIE];
    const { maxAge: _maxAge, ...clearOptions } = this.stateCookieOptions;
    res.clearCookie(STATE_COOKIE, clearOptions);
    const target = await this.social.callback(
      provider,
      typeof code === 'string' ? code : undefined,
      typeof state === 'string' ? state : undefined,
      typeof cookieState === 'string' ? cookieState : undefined,
    );
    res.redirect(target);
  }
}
