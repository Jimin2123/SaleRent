import { PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

import { PaymentMethod } from '../../generated/prisma/enums.js';
import { trim } from '../../utils/transform.util.js';
import { PaymentAllocationsDto } from './payment-allocations.dto.js';

// allocations를 보내지 않으면 결제 기한이 빠른 청구서와 판매부터 채운다. 빈 배열이면 모두 거래처에 남겨 둔다
export class CreatePaymentDto extends PartialType(PaymentAllocationsDto, { skipNullProperties: false }) {
  @IsUUID()
  partnerId: string;

  // 돈을 받은 날 (YYYY-MM-DD). 오늘까지
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'receivedOn은 YYYY-MM-DD 형식이어야 합니다' })
  @IsDateString({ strict: true })
  receivedOn: string;

  // 금액 칸(Int)에 담을 수 있는 값까지
  @IsInt()
  @Min(1)
  @Max(2_147_483_647)
  amount: number;

  @IsEnum(PaymentMethod)
  method: PaymentMethod;

  // 돈이 들어온 우리 계좌. 현금처럼 계좌가 없으면 비운다
  @IsOptional()
  @IsUUID()
  bankAccountId?: string | null;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(255)
  memo?: string | null;
}
