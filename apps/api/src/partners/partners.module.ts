import { Module } from '@nestjs/common';

import { PartnerContactsController } from './partner-contacts.controller.js';
import { PartnerContactsService } from './partner-contacts.service.js';
import { PartnerSitesController } from './partner-sites.controller.js';
import { PartnerSitesService } from './partner-sites.service.js';
import { PartnersController } from './partners.controller.js';
import { PartnersService } from './partners.service.js';

@Module({
  controllers: [PartnersController, PartnerContactsController, PartnerSitesController],
  providers: [PartnersService, PartnerContactsService, PartnerSitesService],
})
export class PartnersModule {}
