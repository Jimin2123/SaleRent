import { OmitType, PartialType } from '@nestjs/swagger';

import { CreateServiceRequestDto } from './create-service-request.dto.js';

// 보낸 항목만 바꾼다. 거래처를 잘못 골랐으면 취소하고 다시 접수한다
export class UpdateServiceRequestDto extends PartialType(OmitType(CreateServiceRequestDto, ['partnerId']), {
  skipNullProperties: false,
}) {}
