import { Matches } from 'class-validator';

export class InvoiceMonthDto {
  // 청구하는 달 (YYYY-MM). 이번 달까지
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/, { message: 'month는 YYYY-MM 형식이어야 합니다' })
  month: string;
}
