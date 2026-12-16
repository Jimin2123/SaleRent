import { Controller, Get, Param, Query, Req, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { CookieOptions, Request, Response } from 'express';

import { oauthStateCookie } from '../../utils/cookie.util.js';
import { SocialAuthService } from './social-auth.service.js';

// 브라우저가 이동하며 부르는 경로라 JSON 대신 리다이렉트로 응답한다
@Controller('auth/social')
export class SocialAuthController {
  private readonly stateCookieOptions: CookieOptions;

  constructor(
    private readonly social: SocialAuthService,
    config: ConfigService,
  ) {
    this.stateCookieOptions = oauthStateCookie.options(
      config.get<string>('NODE_ENV') === 'production',
      SocialAuthService.STATE_TTL,
    );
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
