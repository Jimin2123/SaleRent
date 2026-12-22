import { IsDateString, Matches } from 'class-validator';

import { CountersDto } from '../../rental-contracts/dto/counters.dto.js';

// 고장 난 장비만 먼저 회수한다. 검침하는 색은 돌아온 카운터를 넣는다
export class ReturnServiceItemDto extends CountersDto {
  // 회수한 날 (YYYY-MM-DD). 오늘까지
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'date는 YYYY-MM-DD 형식이어야 합니다' })
  @IsDateString({ strict: true })
  date: string;
}
