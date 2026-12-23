import * as path from 'path';
import { fileURLToPath } from 'url';

import { ThrottlerStorageRedisService } from '@nest-lab/throttler-storage-redis';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { createObserveModule } from '@nestjs/observe';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';

import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AssetsModule } from './assets/assets.module.js';
import { AuthModule } from './auth/auth.module.js';
import { CompaniesModule } from './companies/companies.module.js';
import { envValidationSchema } from './configs/env.config.js';
import { JwtAuthGuard } from './guards/jwt-auth.guard.js';
import { InspectionsModule } from './inspections/inspections.module.js';
import { InvitationsModule } from './invitations/invitations.module.js';
import { MailModule } from './mail/mail.module.js';
import { MembersModule } from './members/members.module.js';
import { MeterReadingsModule } from './meter-readings/meter-readings.module.js';
import { PartnersModule } from './partners/partners.module.js';
import { PaymentsModule } from './payments/payments.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { ProductsModule } from './products/products.module.js';
import { RedisModule } from './redis/redis.module.js';
import { RedisService } from './redis/redis.service.js';
import { RentalContractsModule } from './rental-contracts/rental-contracts.module.js';
import { RentalInvoicesModule } from './rental-invoices/rental-invoices.module.js';
import { SalesModule } from './sales/sales.module.js';
import { ServiceRequestsModule } from './service-requests/service-requests.module.js';
import { StocksModule } from './stocks/stocks.module.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: [path.resolve(__dirname, '../../../.env')],
      validationSchema: envValidationSchema,
    }),

    PrismaModule,
    RedisModule,
    MailModule,
    AuthModule,
    CompaniesModule,
    InvitationsModule,
    MembersModule,
    PartnersModule,
    ProductsModule,
    AssetsModule,
    StocksModule,
    SalesModule,
    RentalContractsModule,
    MeterReadingsModule,
    RentalInvoicesModule,
    PaymentsModule,
    ServiceRequestsModule,
    InspectionsModule,

    // 요청 제한: 기본은 IP당 1분에 100회. 더 엄격한 경로는 @Throttle로 덮어쓴다
    // 카운트는 Redis에 둬서 서버가 여러 대여도 하나로 센다
    ThrottlerModule.forRootAsync({
      inject: [RedisService],
      useFactory: (redis: RedisService) => ({
        throttlers: [{ ttl: 60_000, limit: 100 }],
        storage: new ThrottlerStorageRedisService(redis),
      }),
    }),

    // Distributed tracing, auto-correlated logs, request/job metrics, error
    // telemetry, alarms, and more — out of the box. Sign up at https://observe.nestjs.com
    ObserveModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        appKey: configService.get<string>('APP_KEY')!,
        appSecret: configService.get<string>('APP_SECRET')!,
        serviceId: configService.get<string>('SERVICE_ID')!,
      }),
    }),
  ],
  controllers: [AppController],
  providers: [
    AppService,
    // 전역 가드는 적힌 순서로 돈다: 요청 제한을 먼저 세고, 그다음 로그인 확인 (@Public() 경로 제외)
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
  ],
})
export class AppModule {}
