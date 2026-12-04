import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiCookieAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { CookieOptions, Request, Response } from 'express';
import { REFRESH_COOKIE_NAME, REFRESH_COOKIE_PATH, REFRESH_TOKEN_TTL_MS } from './auth.constants.js';
import { AuthService, type AuthResult } from './auth.service.js';
import type { AuthUser, ClientInfo } from './auth.types.js';
import { CurrentUser } from './current-user.decorator.js';
import { SessionDto, TokenResponseDto } from './dto/auth-response.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { SelectCompanyDto } from './dto/select-company.dto.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';

@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
  private readonly cookieOptions: CookieOptions;

  constructor(
    private readonly auth: AuthService,
    config: ConfigService,
  ) {
    // NFR-05: HttpOnly · Secure · SameSite=Lax. localhost는 브라우저가 http여도 Secure 쿠키를 받는다
    this.cookieOptions = {
      httpOnly: true,
      secure: config.get<boolean>('COOKIE_SECURE') ?? true,
      sameSite: 'lax',
      path: REFRESH_COOKIE_PATH,
    };
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @UseGuards(ThrottlerGuard) // IP당 요청 제한 (NFR-03, 값은 AuthModule)
  @ApiOperation({
    summary: '이메일 + 비밀번호 로그인',
    description:
      '성공하면 Access Token을 본문으로, Refresh Token을 HttpOnly 쿠키로 준다. ' +
      '실패 응답: 401 INVALID_CREDENTIALS, 403 USER_SUSPENDED, 423 ACCOUNT_LOCKED, 429 요청 제한',
  })
  @ApiOkResponse({ type: TokenResponseDto })
  async login(@Body() dto: LoginDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.respond(res, await this.auth.login(dto.email, dto.password, clientInfo(req)));
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiCookieAuth(REFRESH_COOKIE_NAME)
  @ApiOperation({ summary: 'Access Token 재발급 (Refresh Token 교체)' })
  @ApiOkResponse({ type: TokenResponseDto })
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    try {
      return this.respond(res, await this.auth.refresh(refreshCookie(req), clientInfo(req)));
    } catch (e) {
      res.clearCookie(REFRESH_COOKIE_NAME, this.cookieOptions);
      throw e;
    }
  }

  @Post('select-company')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT')
  @ApiCookieAuth(REFRESH_COOKIE_NAME)
  @ApiOperation({
    summary: '사업자 선택·전환',
    description: '선택한 companyId로 Access Token과 Refresh Token을 재발급한다',
  })
  @ApiOkResponse({ type: TokenResponseDto })
  async selectCompany(
    @CurrentUser() user: AuthUser,
    @Body() dto: SelectCompanyDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.respond(
      res,
      await this.auth.selectCompany(user.userId, dto.companyId, refreshCookie(req), clientInfo(req)),
    );
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiCookieAuth(REFRESH_COOKIE_NAME)
  @ApiOperation({ summary: '로그아웃 (현재 기기의 Refresh Token 폐기)' })
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    await this.auth.logout(refreshCookie(req));
    res.clearCookie(REFRESH_COOKIE_NAME, this.cookieOptions);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT')
  @ApiOperation({ summary: '현재 로그인 사용자와 소속 사업자' })
  @ApiOkResponse({ type: SessionDto })
  me(@CurrentUser() user: AuthUser) {
    return this.auth.me(user.userId, user.companyId);
  }

  private respond(res: Response, result: AuthResult): TokenResponseDto {
    const { refreshToken, ...body } = result;
    res.cookie(REFRESH_COOKIE_NAME, refreshToken, { ...this.cookieOptions, maxAge: REFRESH_TOKEN_TTL_MS });
    return body;
  }
}

function refreshCookie(req: Request): string | undefined {
  const value: unknown = req.cookies?.[REFRESH_COOKIE_NAME];
  return typeof value === 'string' && value ? value : undefined;
}

function clientInfo(req: Request): ClientInfo {
  return {
    ip: req.ip?.slice(0, 45) ?? null,
    userAgent: req.get('user-agent')?.slice(0, 500) ?? null,
  };
}
