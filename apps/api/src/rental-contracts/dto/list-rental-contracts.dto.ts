import { Transform } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';

import { RentalContractStatus } from '../../generated/prisma/enums.js';
import { trim } from '../../utils/transform.util.js';

export class ListRentalContractsDto {
  // 계약번호·거래처명·장비 관리번호·시리얼 중 하나에 들어 있으면 찾는다
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  q?: string;

  @IsOptional()
  @IsEnum(RentalContractStatus)
  status?: RentalContractStatus;

  @IsOptional()
  @IsUUID()
  partnerId?: string;

  // 이 장비를 담은 적이 있는 계약. 반납하거나 해지한 계약도 나온다
  @IsOptional()
  @IsUUID()
  assetId?: string;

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
