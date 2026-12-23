import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

import { PaymentMethod } from '../../generated/prisma/enums.js';
import { trim } from '../../utils/transform.util.js';
import { SaleItemDto } from './sale-item.dto.js';

export class CreateSaleDto {
  // 거래중인 매출 거래처만 (서비스에서 확인). 거래처로 등록하지 않은 손님이면 비운다
  @IsOptional()
  @IsUUID()
  partnerId?: string | null;

  // 판매한 날 (YYYY-MM-DD). 오늘까지
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'soldOn은 YYYY-MM-DD 형식이어야 합니다' })
  @IsDateString({ strict: true })
  soldOn: string;

  // 보내지 않으면 판매한 날에 바로 출고한다. true면 등록만 하고 나중에 출고한다
  @ValidateIf((o: CreateSaleDto) => o.shipLater !== undefined)
  @IsBoolean()
  shipLater?: boolean;

  // 돈을 바로 받았으면 받은 방법. 아직 받지 않았으면 비운다. 거래처가 없으면 꼭 있어야 한다 (서비스에서 확인)
  @IsOptional()
  @IsEnum(PaymentMethod)
  paymentMethod?: PaymentMethod | null;

  // 바로 받은 돈이 들어온 우리 계좌. 거래처가 없으면 저장하지 않는다
  @IsOptional()
  @IsUUID()
  bankAccountId?: string | null;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(255)
  memo?: string | null;

  // 보낸 순서대로 보여 준다
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => SaleItemDto)
  items: SaleItemDto[];
}
