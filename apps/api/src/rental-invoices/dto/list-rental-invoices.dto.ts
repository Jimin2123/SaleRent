import { Transform } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

import { trim } from '../../utils/transform.util.js';
import { InvoiceMonthDto } from './invoice-month.dto.js';

export class ListRentalInvoicesDto extends InvoiceMonthDto {
  // 비우면 전부
  @IsOptional()
  @IsIn(['DRAFT', 'CONFIRMED'])
  status?: 'DRAFT' | 'CONFIRMED';

  // 거래처명
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  q?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  page: number = 1;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  size: number = 20;
}
