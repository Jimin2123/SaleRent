import { Transform } from 'class-transformer';
import { IsEnum, IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';

import { PartnerStatus } from '../../generated/prisma/enums.js';
import { trim } from '../../utils/transform.util.js';

export class ListPartnersDto {
  // 이름·사업자번호·전화 중 하나에 들어 있으면 찾는다
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  q?: string;

  // SUPPLIER: 매입거래처, CUSTOMER: 매출거래처 (둘 다인 거래처는 양쪽에 나온다)
  @IsOptional()
  @IsIn(['SUPPLIER', 'CUSTOMER'])
  role?: 'SUPPLIER' | 'CUSTOMER';

  @IsOptional()
  @IsEnum(PartnerStatus)
  status?: PartnerStatus;

  // 이 직원(회사 멤버 id)이 담당하는 거래처만
  @IsOptional()
  @IsUUID()
  managerMemberId?: string;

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
