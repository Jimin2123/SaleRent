import { PartialType } from '@nestjs/swagger';
import { Equals, IsBoolean, ValidateIf } from 'class-validator';

import { CreateBankAccountDto } from './create-bank-account.dto.js';

// 보낸 항목만 바꾼다. 비울 수 없는 항목은 null을 받지 않는다
export class UpdateBankAccountDto extends PartialType(CreateBankAccountDto, { skipNullProperties: false }) {
  // 기본 계좌는 다른 계좌를 기본으로 정해서 바꾼다. false는 받지 않는다
  @ValidateIf((o: UpdateBankAccountDto) => o.isPrimary !== undefined)
  @Equals(true)
  isPrimary?: true;

  // 더 쓰지 않는 계좌는 지우지 않고 false로 둔다 (지난 입금 기록에서 계속 참조)
  @ValidateIf((o: UpdateBankAccountDto) => o.isActive !== undefined)
  @IsBoolean()
  isActive?: boolean;
}
