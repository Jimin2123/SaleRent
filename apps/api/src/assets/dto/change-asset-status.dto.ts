import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

import type { AssetStatus } from '../../generated/prisma/enums.js';
import { trim } from '../../utils/transform.util.js';

// 화면에서 직접 바꾸는 상태. 임대중·판매완료는 계약·판매에서만 바뀐다
export class ChangeAssetStatusDto {
  @IsIn(['AVAILABLE', 'INSPECTING', 'DISPOSED'])
  status: Extract<AssetStatus, 'AVAILABLE' | 'INSPECTING' | 'DISPOSED'>;

  // 예: 토너 누수 점검, 수리 불가 폐기
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(255)
  reason?: string;
}
