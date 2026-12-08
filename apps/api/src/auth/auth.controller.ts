import { Body, Controller, Get, HttpCode, Post, Req, Res, UnauthorizedException, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { CookieOptions, Request, Response } from 'express';
import { Throttle } from '@nestjs/throttler';
import { AuthService, MeResult, SignupResult } from './auth.service.js';
import { LoginDto } from './dto/login.dto.js';
import { JwtAuthGuard, type AuthRequest } from './jwt-auth.guard.js';
import { TokenPair, TokenService } from './token.service.js';

const REFRESH_COOKIE = 'refresh_token';

// 액세스 토큰은 본문으로, 리프레시 토큰은 자바스크립트가 읽을 수 없는 쿠키로만 준다
export interface AccessTokenResult {
  accessToken: string;
}
import { SignupDto } from './dto/signup.dto.js';

@Controller('auth')
export class AuthController {
  private readonly cookieOptions: CookieOptions;

  constructor(
    private readonly authService: AuthService,
    tokens: TokenService,
    config: ConfigService,
  ) {
    this.cookieOptions = {
      httpOnly: true,
      secure: config.get<string>('NODE_ENV') === 'production',
      // 다른 사이트에서 시작한 요청에는 쿠키를 보내지 않는다 (CSRF 방지)
      sameSite: 'strict',
      // 인증 API에만 쿠키를 보낸다
      path: '/api/v1/auth',
      maxAge: tokens.refreshTtl * 1000,
    };
  }

  private sendTokens(res: Response, tokens: TokenPair): AccessTokenResult {
    res.cookie(REFRESH_COOKIE, tokens.refreshToken, this.cookieOptions);
    return { accessToken: tokens.accessToken };
  }

  private readRefreshToken(req: Request): string | undefined {
    const value: unknown = req.cookies?.[REFRESH_COOKIE];
    return typeof value === 'string' && value ? value : undefined;
  }

  // 대표 가입. 직원은 초대 링크로만 가입한다
  // 계정 대량 생성을 막기 위해 IP당 10분에 5회로 제한한다
  @Throttle({ default: { limit: 5, ttl: 600_000 } })
  @Post('signup')
  signup(@Body() dto: SignupDto): Promise<SignupResult> {
    return this.authService.signup(dto);
  }

  // 비밀번호 대입을 막기 위해 IP당 10분에 10회로 제한한다
  @Throttle({ default: { limit: 10, ttl: 600_000 } })
  @Post('login')
  @HttpCode(200)
  async login(@Body() dto: LoginDto, @Res({ passthrough: true }) res: Response): Promise<AccessTokenResult> {
    return this.sendTokens(res, await this.authService.login(dto));
  }

  @Post('refresh')
  @HttpCode(200)
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<AccessTokenResult> {
    const refreshToken = this.readRefreshToken(req);
    if (!refreshToken) throw new UnauthorizedException('유효하지 않은 리프레시 토큰입니다');
    return this.sendTokens(res, await this.authService.refresh(refreshToken));
  }

  @Post('logout')
  @HttpCode(204)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    const refreshToken = this.readRefreshToken(req);
    if (refreshToken) await this.authService.logout(refreshToken);
    const { maxAge: _maxAge, ...clearOptions } = this.cookieOptions;
    res.clearCookie(REFRESH_COOKIE, clearOptions);
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  me(@Req() req: AuthRequest): Promise<MeResult> {
    return this.authService.me(req.user.id);
  }
}
