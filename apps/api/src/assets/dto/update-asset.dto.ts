import { OmitType, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength, ValidateIf } from 'class-validator';

import { trim } from '../../utils/transform.util.js';
import { CreateAssetDto } from './create-asset.dto.js';

// 보낸 항목만 바꾼다. 품목과 상태는 바꾸지 않는다 (상태는 상태 변경으로)
export class UpdateAssetDto extends PartialType(OmitType(CreateAssetDto, ['productId', 'status', 'assetNo'] as const)) {
  @ValidateIf((o: UpdateAssetDto) => o.assetNo !== undefined)
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  assetNo?: string;
}
