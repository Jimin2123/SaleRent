import { Transform } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min } from 'class-validator';

import { SaleStatus } from '../../generated/prisma/enums.js';
import { trim } from '../../utils/transform.util.js';

export class ListSalesDto {
  @IsOptional()
  @IsEnum(SaleStatus)
  status?: SaleStatus;

  // 판매한 달 (YYYY-MM). 비우면 전부
  @IsOptional()
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/, { message: 'month는 YYYY-MM 형식이어야 합니다' })
  month?: string;

  @IsOptional()
  @IsUUID()
  partnerId?: string;

  // 판매번호, 거래처명, 품목명, 자산 관리번호·시리얼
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
