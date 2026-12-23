import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsDateString,
  IsNotEmpty,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

import { trim } from '../../utils/transform.util.js';
import { ServicePartDto } from './service-part.dto.js';

export class CreateServiceVisitDto {
  // 방문한 날 (YYYY-MM-DD). 오늘까지
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'visitedOn은 YYYY-MM-DD 형식이어야 합니다' })
  @IsDateString({ strict: true })
  visitedOn: string;

  // 예: 정착기 교환
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  work: string;

  // 쓴 소모품. 재고에서 빠진다. 쓴 것이 없으면 보내지 않는다
  @ValidateIf((o: CreateServiceVisitDto) => o.parts !== undefined)
  @IsArray()
  @ArrayMaxSize(50)
  @ArrayUnique((part: ServicePartDto) => part?.productId, { message: '같은 소모품은 한 번만 넣을 수 있습니다' })
  @ValidateNested({ each: true })
  @Type(() => ServicePartDto)
  parts?: ServicePartDto[];
}
