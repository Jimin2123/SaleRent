import { Transform } from 'class-transformer';
import { IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min } from 'class-validator';

import { trim } from '../../utils/transform.util.js';

export class ListPaymentsDto {
  // 돈을 받은 달 (YYYY-MM). 비우면 전부
  @IsOptional()
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/, { message: 'month는 YYYY-MM 형식이어야 합니다' })
  month?: string;

  @IsOptional()
  @IsUUID()
  partnerId?: string;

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
