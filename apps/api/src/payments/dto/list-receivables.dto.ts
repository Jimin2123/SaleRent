import { Transform } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

import { trim } from '../../utils/transform.util.js';

export class ListReceivablesDto {
  // OVERDUE면 결제 기한이 지난 청구서가 있는 거래처만. 비우면 전부
  @IsOptional()
  @IsIn(['OVERDUE'])
  status?: 'OVERDUE';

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
