import { Module } from '@nestjs/common';

import { BankAccountsController } from './bank-accounts.controller.js';
import { BankAccountsService } from './bank-accounts.service.js';
import { CompaniesController } from './companies.controller.js';
import { CompaniesService } from './companies.service.js';

@Module({
  controllers: [CompaniesController, BankAccountsController],
  providers: [CompaniesService, BankAccountsService],
})
export class CompaniesModule {}
