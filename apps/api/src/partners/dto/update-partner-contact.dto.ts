import { OmitType, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsNotEmpty, IsString, MaxLength, ValidateIf } from 'class-validator';

import { trim } from '../../utils/transform.util.js';
import { CreatePartnerContactDto } from './create-partner-contact.dto.js';

// 보낸 항목만 바꾼다. 비울 수 없는 항목은 null을 받지 않는다
export class UpdatePartnerContactDto extends PartialType(
  OmitType(CreatePartnerContactDto, ['name', 'isPrimary'] as const),
) {
  @ValidateIf((o: UpdatePartnerContactDto) => o.name !== undefined)
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  name?: string;

  @ValidateIf((o: UpdatePartnerContactDto) => o.isPrimary !== undefined)
  @IsBoolean()
  isPrimary?: boolean;

  // 퇴사·변경 시 지우지 않고 false로 둔다 (과거 문서에서 계속 참조)
  @ValidateIf((o: UpdatePartnerContactDto) => o.isActive !== undefined)
  @IsBoolean()
  isActive?: boolean;
}
