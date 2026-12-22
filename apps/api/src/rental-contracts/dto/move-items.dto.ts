import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsDateString,
  IsUUID,
  Matches,
  ValidateNested,
} from 'class-validator';

import { CountersDto } from './counters.dto.js';

export class MoveItemDto extends CountersDto {
  // 계약 장비 줄의 id (자산 id가 아님)
  @IsUUID()
  itemId: string;
}

// 출고와 반납. 같은 날 여러 대를 한 번에 처리한다
export class MoveItemsDto {
  // 출고일 또는 반납일 (YYYY-MM-DD). 지난 날짜도 되지만 앞으로의 날짜는 안 된다
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'date는 YYYY-MM-DD 형식이어야 합니다' })
  @IsDateString({ strict: true })
  date: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ArrayUnique((item: MoveItemDto) => item?.itemId, { message: '같은 장비를 두 번 넣을 수 없습니다' })
  @ValidateNested({ each: true })
  @Type(() => MoveItemDto)
  items: MoveItemDto[];
}
