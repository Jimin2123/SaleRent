import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsUUID } from 'class-validator';

import { InvoiceMonthDto } from './invoice-month.dto.js';

// 한 달 치 청구서를 여러 거래처 한 번에 확정한다
export class ConfirmInvoicesDto extends InvoiceMonthDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  partnerIds: string[];
}
