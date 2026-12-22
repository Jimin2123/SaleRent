import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

import { AllowanceMethod, PaymentMethod, ProrationMethod } from '../../generated/prisma/enums.js';
import { RentalContractItemDto } from './rental-contract-item.dto.js';

export class CreateRentalContractDto {
  // 거래중인 매출 거래처만 (서비스에서 확인)
  @IsUUID()
  partnerId: string;

  // 재계약이면 이전 계약. 거래처가 같아야 한다 (서비스에서 확인)
  @IsOptional()
  @IsUUID()
  renewedFromId?: string;

  // YYYY-MM-DD
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'startDate는 YYYY-MM-DD 형식이어야 합니다' })
  @IsDateString({ strict: true })
  startDate: string;

  // 만기일. 시작일과 같거나 뒤
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'endDate는 YYYY-MM-DD 형식이어야 합니다' })
  @IsDateString({ strict: true })
  endDate: string;

  // 결제 조건을 보내지 않으면 거래처 기본값을 쓴다. null이면 비워 둔다
  @IsOptional()
  @IsEnum(PaymentMethod)
  paymentMethod?: PaymentMethod | null;

  // 1~31. 말일보다 크면 말일로 청구한다
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(31)
  paymentDay?: number | null;

  // 기본 매수 계산 방식. 보내지 않으면 장비별. 합산이면 장비들의 초과 단가가 같아야 한다 (서비스에서 확인)
  @ValidateIf((o: CreateRentalContractDto) => o.allowanceMethod !== undefined)
  @IsEnum(AllowanceMethod)
  allowanceMethod?: AllowanceMethod;

  // 달 중간에 시작하거나 끝난 장비를 계산하는 방식. 보내지 않으면 회사 기본값
  @ValidateIf((o: CreateRentalContractDto) => o.prorationMethod !== undefined)
  @IsEnum(ProrationMethod)
  prorationMethod?: ProrationMethod;

  // 정기점검 주기(개월). 보내지 않으면 회사 기본값, null이면 점검하지 않는다
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(60)
  inspectionMonths?: number | null;

  // 점검할 날(1~31). 말일보다 크면 말일. 점검하지 않으면 저장하지 않는다
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(31)
  inspectionDay?: number | null;

  // 보증금 (원 단위). 보내지 않으면 0
  @ValidateIf((o: CreateRentalContractDto) => o.deposit !== undefined)
  @IsInt()
  @Min(0)
  @Max(2_147_483_647)
  deposit?: number;

  @IsOptional()
  @IsString()
  memo?: string | null;

  // 보낸 순서대로 보여 준다. 한 장비는 한 번만
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ArrayUnique((item: RentalContractItemDto) => item?.assetId, { message: '같은 장비를 두 번 담을 수 없습니다' })
  @ValidateNested({ each: true })
  @Type(() => RentalContractItemDto)
  items: RentalContractItemDto[];
}
