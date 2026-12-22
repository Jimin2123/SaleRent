import { OmitType, PartialType } from '@nestjs/swagger';

import { CreateRentalContractDto } from './create-rental-contract.dto.js';

// 보낸 항목만 바꾼다. 장비 목록은 보내면 통째로 바꾼다. 어느 계약의 재계약인지는 바꿀 수 없다
export class UpdateRentalContractDto extends PartialType(OmitType(CreateRentalContractDto, ['renewedFromId']), {
  skipNullProperties: false,
}) {}
