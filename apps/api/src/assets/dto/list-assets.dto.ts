import { Transform } from 'class-transformer';
import { IsEnum, IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';

import { AssetStatus } from '../../generated/prisma/enums.js';
import { trim } from '../../utils/transform.util.js';

export class ListAssetsDto {
  // 관리번호·시리얼·품목명 중 하나에 들어 있으면 찾는다
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  q?: string;

  @IsOptional()
  @IsUUID()
  productId?: string;

  @IsOptional()
  @IsEnum(AssetStatus)
  status?: AssetStatus;

  // 'true'면 렌탈 계약에 담을 수 있는 자산만 (렌탈할 수 있는 품목이고, 판매·폐기하지 않음)
  @IsOptional()
  @IsIn(['true'])
  rentable?: 'true';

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
