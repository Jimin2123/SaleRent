import { Transform } from 'class-transformer';
import { IsOptional, IsString, MaxLength } from 'class-validator';

import { trim } from '../../utils/transform.util.js';
import { MoveItemsDto } from './move-items.dto.js';

// 해지할 장비. 나가 있는 장비만 카운터를 넣는다. 남은 장비가 없으면 계약이 종료된다
export class TerminateContractDto extends MoveItemsDto {
  // 예: 폐업, 다른 업체로 변경
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(200)
  reason?: string;
}
