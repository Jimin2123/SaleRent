import { Transform } from 'class-transformer';
import { IsBoolean, IsInt, IsNotEmpty, IsString, MaxLength, Min, ValidateIf } from 'class-validator';

import { trim } from '../../utils/transform.util.js';

// 보낸 항목만 바꾼다. 상위 분류는 바꾸지 않는다
export class UpdateProductCategoryDto {
  @ValidateIf((o: UpdateProductCategoryDto) => o.name !== undefined)
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  name?: string;

  @ValidateIf((o: UpdateProductCategoryDto) => o.sortOrder !== undefined)
  @IsInt()
  @Min(0)
  sortOrder?: number;

  // 더 쓰지 않는 분류는 지우지 않고 false로 둔다 (기존 품목이 계속 참조)
  @ValidateIf((o: UpdateProductCategoryDto) => o.isActive !== undefined)
  @IsBoolean()
  isActive?: boolean;
}
