import { Transform } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

import { trim } from '../../utils/transform.util.js';

// 산 물건 입고. 매입 문서 없이 화면에서 바로 한다
export class ReceiveStockDto {
  // 들어온 개수. 지금 재고에 더한다
  @IsInt()
  @Min(1)
  @Max(100_000)
  quantity: number;

  // 예: 산 곳
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(255)
  memo?: string;
}
