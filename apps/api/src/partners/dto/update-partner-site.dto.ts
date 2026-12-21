import { OmitType, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsNotEmpty, IsString, MaxLength, ValidateIf } from 'class-validator';

import { trim } from '../../utils/transform.util.js';
import { CreatePartnerSiteDto } from './create-partner-site.dto.js';

// 보낸 항목만 바꾼다. 비울 수 없는 항목은 null을 받지 않는다
export class UpdatePartnerSiteDto extends PartialType(OmitType(CreatePartnerSiteDto, ['name'] as const)) {
  @ValidateIf((o: UpdatePartnerSiteDto) => o.name !== undefined)
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name?: string;

  // 더 쓰지 않는 장소는 지우지 않고 false로 둔다 (과거 계약·AS에서 계속 참조)
  @ValidateIf((o: UpdatePartnerSiteDto) => o.isActive !== undefined)
  @IsBoolean()
  isActive?: boolean;
}
