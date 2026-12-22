import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsDateString,
  Matches,
  ValidateNested,
} from 'class-validator';

import { MoveItemDto } from '../../rental-contracts/dto/move-items.dto.js';

// 한 달 치 검침을 여러 대 한 번에 넣는다. 이미 검침한 장비는 덮어쓴다
export class SaveMeterReadingsDto {
  // 어느 달의 사용량인지 (YYYY-MM). 이번 달까지
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/, { message: 'month는 YYYY-MM 형식이어야 합니다' })
  month: string;

  // 카운터를 읽은 날 (YYYY-MM-DD). 그 달 1일부터 오늘까지
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'readOn은 YYYY-MM-DD 형식이어야 합니다' })
  @IsDateString({ strict: true })
  readOn: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ArrayUnique((item: MoveItemDto) => item?.itemId, { message: '같은 장비를 두 번 넣을 수 없습니다' })
  @ValidateNested({ each: true })
  @Type(() => MoveItemDto)
  items: MoveItemDto[];
}
