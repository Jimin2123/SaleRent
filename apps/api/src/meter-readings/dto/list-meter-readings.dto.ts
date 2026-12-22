import { Transform } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min } from 'class-validator';

import { trim } from '../../utils/transform.util.js';

export class ListMeterReadingsDto {
  // 검침할 달 (YYYY-MM)
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/, { message: 'month는 YYYY-MM 형식이어야 합니다' })
  month: string;

  // 비우면 전부
  @IsOptional()
  @IsIn(['READ', 'UNREAD'])
  status?: 'READ' | 'UNREAD';

  // 계약번호·거래처명·장비 관리번호·시리얼 중 하나에 들어 있으면 찾는다
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  q?: string;

  @IsOptional()
  @IsUUID()
  partnerId?: string;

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
