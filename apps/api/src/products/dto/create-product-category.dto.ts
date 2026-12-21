import { Transform } from 'class-transformer';
import { IsInt, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength, Min } from 'class-validator';

import { trim } from '../../utils/transform.util.js';

export class CreateProductCategoryDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  name: string;

  // 없으면 대분류, 있으면 그 대분류 밑 중분류
  @IsOptional()
  @IsUUID()
  parentId?: string;

  // 작을수록 앞
  @IsOptional()
  @IsInt()
  @Min(0)
  sortOrder?: number;
}
