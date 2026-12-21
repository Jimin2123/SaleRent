import { Transform } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, MaxLength, NotEquals } from 'class-validator';

import type { StockMovementReason } from '../../generated/prisma/enums.js';
import { trim } from '../../utils/transform.util.js';

// 화면에서 직접 하는 재고 변경. 매입 입고·판매 출고는 매입·판매 문서에서만 생긴다
export class AdjustStockDto {
  // ADJUSTMENT: 기초 입력·실제 수량 맞추기 (+/-), DISPOSAL: 폐기 (-)
  @IsIn(['ADJUSTMENT', 'DISPOSAL'])
  reason: Extract<StockMovementReason, 'ADJUSTMENT' | 'DISPOSAL'>;

  // 늘리면 +, 줄이면 -. 폐기는 - 만 (서비스에서 확인)
  @IsInt()
  @NotEquals(0)
  quantityDelta: number;

  // 예: 기초 재고, 실사 결과, 파손
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(255)
  memo?: string;
}
