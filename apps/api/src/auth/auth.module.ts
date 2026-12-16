import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';

import { jwtConfig } from '../configs/jwt.config.js';
import { JwtAuthGuard } from '../guards/jwt-auth.guard.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { SocialAuthController } from './social/social-auth.controller.js';
import { SocialAuthService } from './social/social-auth.service.js';
import { TokenService } from './token.service.js';

@Module({
  imports: [
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: jwtConfig,
    }),
  ],
  controllers: [AuthController, SocialAuthController],
  providers: [AuthService, TokenService, JwtAuthGuard, SocialAuthService],
})
export class AuthModule {}
