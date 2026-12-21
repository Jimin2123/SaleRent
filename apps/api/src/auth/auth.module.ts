import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';

import { jwtConfig } from '../configs/jwt.config.js';
import { InvitationsModule } from '../invitations/invitations.module.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { BusinessStatusService } from './business-status.service.js';
import { SocialAuthController } from './social/social-auth.controller.js';
import { SocialAuthService } from './social/social-auth.service.js';
import { TokenService } from './token.service.js';

@Module({
  imports: [
    InvitationsModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: jwtConfig,
    }),
  ],
  controllers: [AuthController, SocialAuthController],
  providers: [AuthService, TokenService, SocialAuthService, BusinessStatusService],
  // 전역 JwtAuthGuard(AppModule)가 쓴다
  exports: [TokenService],
})
export class AuthModule {}
