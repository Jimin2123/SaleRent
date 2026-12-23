import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

import { ProductType, ProductUnit, TrackingType } from '../../generated/prisma/enums.js';
import { trim } from '../../utils/transform.util.js';

// 길이 제한은 products 컬럼 크기에 맞춘다. 선택 항목은 null로 비울 수 있다
export class CreateProductDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  @IsUUID()
  categoryId: string;

  @IsEnum(ProductType)
  productType: ProductType;

  // 서비스만 NONE, 렌탈 품목은 SERIAL (서비스에서 확인)
  @IsEnum(TrackingType)
  trackingType: TrackingType;

  // 목록에서 고른다. 보내지 않으면 대(DEVICE). null은 받지 않는다
  @ValidateIf((o: CreateProductDto) => o.unit !== undefined)
  @IsEnum(ProductUnit)
  unit?: ProductUnit;

  // 렌탈·판매 중 하나 이상 (서비스에서 확인)
  @IsOptional()
  @IsBoolean()
  isRentable?: boolean;

  @IsOptional()
  @IsBoolean()
  isSellable?: boolean;

  // 규격·모델명·사양
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(255)
  spec?: string | null;

  // 원 단위
  @IsOptional()
  @IsInt()
  @Min(0)
  defaultSalePrice?: number | null;

  // 마지막으로 산 단가. 부가세를 뺀 원 단위. 입고하거나 장비를 등록할 때 단가를 적으면 바뀐다
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(2_147_483_647)
  lastPurchasePrice?: number | null;

  @IsOptional()
  @IsString()
  memo?: string | null;
}
