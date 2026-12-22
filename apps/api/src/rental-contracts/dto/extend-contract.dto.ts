import { IsDateString, Matches } from 'class-validator';

export class ExtendContractDto {
  // 새 만기일 (YYYY-MM-DD). 지금 만기일보다 뒤
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'endDate는 YYYY-MM-DD 형식이어야 합니다' })
  @IsDateString({ strict: true })
  endDate: string;
}
