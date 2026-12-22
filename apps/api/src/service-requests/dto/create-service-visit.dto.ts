import { Transform } from 'class-transformer';
import { IsDateString, IsNotEmpty, IsString, Matches, MaxLength } from 'class-validator';

import { trim } from '../../utils/transform.util.js';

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
}
