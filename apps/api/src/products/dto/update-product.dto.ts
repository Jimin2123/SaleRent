import { OmitType, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsEnum, IsNotEmpty, IsString, IsUUID, MaxLength, ValidateIf } from 'class-validator';

import { ProductType, TrackingType } from '../../generated/prisma/enums.js';
import { trim } from '../../utils/transform.util.js';
import { CreateProductDto } from './create-product.dto.js';

// 보낸 항목만 바꾼다. 비울 수 없는 항목은 null을 받지 않는다. 상태(단종)는 따로 바꾼다
export class UpdateProductDto extends PartialType(
  OmitType(CreateProductDto, [
    'code',
    'name',
    'categoryId',
    'productType',
    'trackingType',
    'unit',
    'isRentable',
    'isSellable',
  ] as const),
) {
  @ValidateIf((o: UpdateProductDto) => o.code !== undefined)
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  code?: string;

  @ValidateIf((o: UpdateProductDto) => o.name !== undefined)
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name?: string;

  @ValidateIf((o: UpdateProductDto) => o.categoryId !== undefined)
  @IsUUID()
  categoryId?: string;

  // 자산·재고 이력이 생긴 뒤에는 바꿀 수 없다 (서비스에서 확인)
  @ValidateIf((o: UpdateProductDto) => o.productType !== undefined)
  @IsEnum(ProductType)
  productType?: ProductType;

  @ValidateIf((o: UpdateProductDto) => o.trackingType !== undefined)
  @IsEnum(TrackingType)
  trackingType?: TrackingType;

  @ValidateIf((o: UpdateProductDto) => o.unit !== undefined)
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  unit?: string;

  @ValidateIf((o: UpdateProductDto) => o.isRentable !== undefined)
  @IsBoolean()
  isRentable?: boolean;

  @ValidateIf((o: UpdateProductDto) => o.isSellable !== undefined)
  @IsBoolean()
  isSellable?: boolean;
}
