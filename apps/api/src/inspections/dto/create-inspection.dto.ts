import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsDateString,
  IsNotEmpty,
  IsObject,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

import { trim } from '../../utils/transform.util.js';
import { InspectionPartDto } from './inspection-part.dto.js';
import { InspectionRepairDto } from './inspection-repair.dto.js';

export class CreateInspectionDto {
  @IsUUID()
  contractId: string;

  // 점검한 날 (YYYY-MM-DD). 오늘까지, 장비가 나가 있던 날만 (서비스에서 확인)
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'inspectedOn은 YYYY-MM-DD 형식이어야 합니다' })
  @IsDateString({ strict: true })
  inspectedOn: string;

  // 예: 롤러 청소, 토너 교환
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  work: string;

  // 고친 것이 없으면 보내지 않는다
  @ValidateIf((o: CreateInspectionDto) => o.repair !== undefined)
  @IsObject()
  @ValidateNested()
  @Type(() => InspectionRepairDto)
  repair?: InspectionRepairDto;

  // 쓴 소모품. 재고에서 빠진다. 고친 것이 있으면 AS의 소모품으로 남는다
  @ValidateIf((o: CreateInspectionDto) => o.parts !== undefined)
  @IsArray()
  @ArrayMaxSize(50)
  @ArrayUnique((part: InspectionPartDto) => part?.productId, { message: '같은 소모품은 한 번만 넣을 수 있습니다' })
  @ValidateNested({ each: true })
  @Type(() => InspectionPartDto)
  parts?: InspectionPartDto[];
}
