import { IsEnum } from 'class-validator';

import { PartnerStatus } from '../../generated/prisma/enums.js';

export class UpdatePartnerStatusDto {
  @IsEnum(PartnerStatus)
  status: PartnerStatus;
}
