import { Transform, Type } from 'class-transformer';
import {
  IsDateString,
  IsDefined,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';

import { trim } from '../../utils/transform.util.js';
import { CountersDto } from './counters.dto.js';

// 쓰던 장비를 반납하고 다른 장비를 같은 장소·요금으로 출고한다. 먼저 반납한 장비를 나중에 대신할 때도 쓴다
export class ReplaceItemDto {
  // 교체한 날 (YYYY-MM-DD). 새 장비의 출고일이고, 앞 장비를 함께 반납하면 그 반납일
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'date는 YYYY-MM-DD 형식이어야 합니다' })
  @IsDateString({ strict: true })
  date: string;

  // 새로 나갈 자산
  @IsUUID()
  assetId: string;

  // 돌아온 장비의 카운터. 이미 반납한 장비면 넣지 않는다
  @IsOptional()
  @ValidateNested()
  @Type(() => CountersDto)
  returned?: CountersDto;

  // 새로 나가는 장비의 카운터
  @IsDefined()
  @ValidateNested()
  @Type(() => CountersDto)
  dispatched: CountersDto;

  // 예: 정착기 고장
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(200)
  reason?: string;
}
