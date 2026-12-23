import { IsDateString, Matches } from 'class-validator';

export class ShipSaleDto {
  // 물건을 내보낸 날 (YYYY-MM-DD). 판매한 날부터 오늘까지
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'shippedOn은 YYYY-MM-DD 형식이어야 합니다' })
  @IsDateString({ strict: true })
  shippedOn: string;
}
