import { Body, Controller, Get, HttpCode, Post, Req, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthService, MeResult, SignupResult } from './auth.service.js';
import { LoginDto, RefreshTokenDto } from './dto/login.dto.js';
import { JwtAuthGuard, type AuthRequest } from './jwt-auth.guard.js';
import type { TokenPair } from './token.service.js';
import { SignupDto } from './dto/signup.dto.js';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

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
  login(@Body() dto: LoginDto): Promise<TokenPair> {
    return this.authService.login(dto);
  }

  @Post('refresh')
  @HttpCode(200)
  refresh(@Body() dto: RefreshTokenDto): Promise<TokenPair> {
    return this.authService.refresh(dto.refreshToken);
  }

  @Post('logout')
  @HttpCode(204)
  logout(@Body() dto: RefreshTokenDto): Promise<void> {
    return this.authService.logout(dto.refreshToken);
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  me(@Req() req: AuthRequest): Promise<MeResult> {
    return this.authService.me(req.user.id);
  }
}
