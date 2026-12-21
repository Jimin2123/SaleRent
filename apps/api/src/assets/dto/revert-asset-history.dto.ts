import { Transform } from 'class-transformer';
import { IsOptional, IsString, MaxLength } from 'class-validator';

import { trim } from '../../utils/transform.util.js';

export class RevertAssetHistoryDto {
  // 예: 다른 장비를 잘못 골라 폐기함
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(255)
  reason?: string;
}
