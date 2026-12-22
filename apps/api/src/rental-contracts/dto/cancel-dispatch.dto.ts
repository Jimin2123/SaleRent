import { Transform } from 'class-transformer';
import { IsOptional, IsString, MaxLength } from 'class-validator';

import { trim } from '../../utils/transform.util.js';

export class CancelDispatchDto {
  // 예: 다른 장비를 잘못 골라 출고함
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(200)
  reason?: string;
}
