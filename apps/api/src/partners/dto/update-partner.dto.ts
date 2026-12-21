import { OmitType, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsEnum, IsNotEmpty, IsString, MaxLength, ValidateIf } from 'class-validator';

import { PartyType } from '../../generated/prisma/enums.js';
import { trim } from '../../utils/transform.util.js';
import { CreatePartnerDto } from './create-partner.dto.js';

// 보낸 항목만 바꾼다. 비울 수 없는 항목은 null을 받지 않는다
// 담당자는 담당자 API로 따로 고친다
export class UpdatePartnerDto extends PartialType(
  OmitType(CreatePartnerDto, ['partyType', 'name', 'isSupplier', 'isCustomer', 'contacts'] as const),
) {
  @ValidateIf((o: UpdatePartnerDto) => o.partyType !== undefined)
  @IsEnum(PartyType)
  partyType?: PartyType;

  @ValidateIf((o: UpdatePartnerDto) => o.name !== undefined)
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name?: string;

  @ValidateIf((o: UpdatePartnerDto) => o.isSupplier !== undefined)
  @IsBoolean()
  isSupplier?: boolean;

  @ValidateIf((o: UpdatePartnerDto) => o.isCustomer !== undefined)
  @IsBoolean()
  isCustomer?: boolean;
}
