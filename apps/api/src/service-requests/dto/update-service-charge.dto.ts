import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsInt,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export class ServicePartPriceDto {
  // 방문 기록에 적은 소모품 한 줄
  @IsUUID()
  id: string;

  @IsInt()
  @Min(0)
  @Max(2_147_483_647)
  unitPrice: number;
}

// AS로 받을 돈. 합계는 서버에서 계산한다
export class UpdateServiceChargeDto {
  // 수리비. 소모품 값은 따로 더해진다
  @IsInt()
  @Min(0)
  @Max(2_147_483_647)
  laborFee: number;

  // 부가세를 받지 않으면 false
  @IsBoolean()
  hasVat: boolean;

  // 단가를 바꿀 소모품. 보내지 않은 소모품은 그대로 둔다
  @IsArray()
  @ArrayMaxSize(500)
  @ArrayUnique((part: ServicePartPriceDto) => part?.id, { message: '같은 소모품을 두 번 넣을 수 없습니다' })
  @ValidateNested({ each: true })
  @Type(() => ServicePartPriceDto)
  parts: ServicePartPriceDto[];
}
