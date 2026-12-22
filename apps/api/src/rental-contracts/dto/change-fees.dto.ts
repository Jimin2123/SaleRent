import { OmitType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsUUID, Matches, ValidateNested } from 'class-validator';

import { RentalContractItemDto } from './rental-contract-item.dto.js';

export class ItemFeeDto extends OmitType(RentalContractItemDto, ['assetId', 'siteId']) {
  // 계약 장비 줄의 id (자산 id가 아님)
  @IsUUID()
  itemId: string;
}

// 적용 월부터 쓸 요금. 같은 달에 이미 정한 요금이 있으면 덮어쓴다
export class ChangeFeesDto {
  // 적용 시작 월 (YYYY-MM). 이번 달부터
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/, { message: 'effectiveMonth는 YYYY-MM 형식이어야 합니다' })
  effectiveMonth: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ArrayUnique((item: ItemFeeDto) => item?.itemId, { message: '같은 장비를 두 번 넣을 수 없습니다' })
  @ValidateNested({ each: true })
  @Type(() => ItemFeeDto)
  items: ItemFeeDto[];
}
