import { Body, Controller, Post } from '@nestjs/common';
import { AuthService, SignupResult } from './auth.service.js';
import { SignupDto } from './dto/signup.dto.js';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  // 대표 가입. 직원은 초대 링크로만 가입한다
  @Post('signup')
  signup(@Body() dto: SignupDto): Promise<SignupResult> {
    return this.authService.signup(dto);
  }
}
