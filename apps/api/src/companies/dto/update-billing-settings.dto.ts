import { PartialType } from '@nestjs/swagger';
import { IsBoolean, IsEnum } from 'class-validator';

import { PaymentDueMonth } from '../../generated/prisma/enums.js';
import { ProrationMethodDto } from './proration-method.dto.js';

class BillingSettingsDto extends ProrationMethodDto {
  @IsEnum(PaymentDueMonth)
  paymentDueMonth: PaymentDueMonth;

  @IsBoolean()
  saleVatIncluded: boolean;
}

// 보낸 항목만 바꾼다. null은 받지 않는다
export class UpdateBillingSettingsDto extends PartialType(BillingSettingsDto, { skipNullProperties: false }) {}
