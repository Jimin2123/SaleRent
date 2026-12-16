import { Body, Controller, Get, HttpCode, Post, Req, Res, UnauthorizedException, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { CookieOptions, Request, Response } from 'express';
import { Throttle } from '@nestjs/throttler';
import { AuthService, MeResult } from './auth.service.js';
import { LoginDto } from './dto/login.dto.js';
import { JwtAuthGuard, type AuthRequest } from '../guards/jwt-auth.guard.js';
import { TokenService } from './token.service.js';
import type { AccessTokenResult } from '../interfaces/jwt.interface.js';
import { SignupDto } from './dto/signup.dto.js';
import { SocialExchangeDto } from './dto/social-exchange.dto.js';
import { clearAuthCookies, readRefreshToken, setAuthCookies } from '../utils/cookie.util.js';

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

  // 대표 가입. 직원은 초대 링크로만 가입한다
  // 계정 대량 생성을 막기 위해 IP당 10분에 5회로 제한한다
  @Throttle({ default: { limit: 5, ttl: 600_000 } })
  @Post('signup')
  async signup(@Body() dto: SignupDto, @Res({ passthrough: true }) res: Response): Promise<AccessTokenResult> {
    const tokens = await this.authService.signup(dto);
    return setAuthCookies(res, tokens, this.cookieOptions);
  }

  // 비밀번호 대입을 막기 위해 IP당 10분에 10회로 제한한다
  @Throttle({ default: { limit: 10, ttl: 600_000 } })
  @Post('login')
  @HttpCode(200)
  async login(@Body() dto: LoginDto, @Res({ passthrough: true }) res: Response): Promise<AccessTokenResult> {
    const tokens = await this.authService.login(dto);
    return setAuthCookies(res, tokens, this.cookieOptions);
  }

  // 소셜 로그인 콜백이 웹에 넘긴 1회용 코드를 토큰으로 바꾼다
  @Post('social/exchange')
  @HttpCode(200)
  async exchange(
    @Body() dto: SocialExchangeDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AccessTokenResult> {
    const tokens = await this.authService.exchangeLoginCode(dto.code);
    return setAuthCookies(res, tokens, this.cookieOptions);
  }

  @Post('refresh')
  @HttpCode(200)
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<AccessTokenResult> {
    const refreshToken = readRefreshToken(req);
    if (!refreshToken) throw new UnauthorizedException('유효하지 않은 리프레시 토큰입니다');
    const tokens = await this.authService.refresh(refreshToken);

    return setAuthCookies(res, tokens, this.cookieOptions);
  }

  @Post('logout')
  @HttpCode(204)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    const refreshToken = readRefreshToken(req);
    if (refreshToken) await this.authService.logout(refreshToken);
    clearAuthCookies(res, this.cookieOptions);
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  me(@Req() req: AuthRequest): Promise<MeResult> {
    return this.authService.me(req.user.id);
  }
}
