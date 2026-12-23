import { Transform } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';

import { ServiceRequestStatus } from '../../generated/prisma/enums.js';
import { trim } from '../../utils/transform.util.js';

export class ListServiceRequestsDto {
  // UNFINISHED면 접수와 진행 중을 함께
  @IsOptional()
  @IsIn([...Object.values(ServiceRequestStatus), 'UNFINISHED'])
  status?: ServiceRequestStatus | 'UNFINISHED';

  // 이 직원(회사 멤버 id)이 담당하는 접수만
  @IsOptional()
  @IsUUID()
  assigneeMemberId?: string;

  @IsOptional()
  @IsUUID()
  partnerId?: string;

  // 이 자산의 지난 접수. 다른 계약에 나가 있을 때의 것도 나온다
  @IsOptional()
  @IsUUID()
  assetId?: string;

  // 거래처명·관리번호·시리얼·증상 중 하나에 들어 있으면 찾는다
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
