import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

import { trim } from '../../utils/transform.util.js';

export class SearchProductCategoriesDto {
  // 분류 이름이나 그 대분류 이름에 들어 있으면 찾는다 (예: 프린터)
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  q: string;
}
