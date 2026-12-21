import { Transform } from 'class-transformer';
import { IsBoolean, IsEnum, IsInt, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength, Min } from 'class-validator';

import { ProductType, TrackingType } from '../../generated/prisma/enums.js';
import { trim } from '../../utils/transform.util.js';

// 길이 제한은 products 컬럼 크기에 맞춘다. 선택 항목은 null로 비울 수 있다
export class CreateProductDto {
  // 회사 안에서 겹치면 안 된다 (예: MFP-C3530)
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  code: string;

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

  // 대, 개, 박스, 회
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  unit: string;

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

  @IsOptional()
  @IsString()
  memo?: string | null;
}
