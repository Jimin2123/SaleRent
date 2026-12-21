import { Transform } from 'class-transformer';
import { IsOptional, IsString, MaxLength } from 'class-validator';

import { trim } from '../../utils/transform.util.js';

export class SearchProductCategoriesDto {
  // 분류 이름이나 그 대분류 이름에 들어 있으면 찾는다 (예: 프린터). 없거나 비면 전체
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(50)
  q?: string;
}
