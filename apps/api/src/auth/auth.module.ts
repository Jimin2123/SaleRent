import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';
import { TokenService, parseDuration } from './token.service.js';

@Module({
  imports: [
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const issuer = config.getOrThrow<string>('TOKEN_ISSUER');
        const audience = config.getOrThrow<string>('TOKEN_AUDIENCE');
        return {
          secret: config.getOrThrow<string>('JWT_ACCESS_TOKEN_SECRET_KEY'),
          signOptions: {
            expiresIn: parseDuration(config.getOrThrow<string>('JWT_ACCESS_TOKEN_EXPIRATION_TIME')),
            issuer,
            audience,
          },
          verifyOptions: { issuer, audience },
        };
      },
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, TokenService, JwtAuthGuard],
})
export class AuthModule {}
