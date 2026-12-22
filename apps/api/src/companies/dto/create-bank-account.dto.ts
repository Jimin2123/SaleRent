import { Transform } from 'class-transformer';
import { IsNotEmpty, IsOptional, IsString, Matches, MaxLength } from 'class-validator';

import { trim } from '../../utils/transform.util.js';

// 길이 제한은 company_bank_accounts 컬럼 크기에 맞춘다. 선택 항목은 null로 비울 수 있다
export class CreateBankAccountDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  bankName: string;

  @Transform(trim)
  @Matches(/^[0-9]+(-[0-9]+)*$/, { message: '계좌번호는 숫자와 하이픈(-)만 쓸 수 있습니다' })
  @MaxLength(30)
  accountNumber: string;

  // 예금주
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  accountHolder: string;

  // 구분하기 쉬운 이름. 예: 렌탈료 전용
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(50)
  alias?: string | null;
}
