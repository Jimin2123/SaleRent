import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsInt,
  IsOptional,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

import { targetId } from '../../utils/payment.util.js';

export class AllocationDto {
  // 청구서, 판매, AS 중 하나만 (서비스에서 확인)
  @IsOptional()
  @IsUUID()
  invoiceId?: string | null;

  @IsOptional()
  @IsUUID()
  saleId?: string | null;

  @IsOptional()
  @IsUUID()
  serviceRequestId?: string | null;

  @IsInt()
  @Min(1)
  @Max(2_147_483_647)
  amount: number;
}

// 받은 돈을 어느 청구서나 판매, AS에 얼마 쓸지. 합계가 입금액보다 적으면 나머지는 거래처에 남는다
export class PaymentAllocationsDto {
  @IsArray()
  @ArrayMaxSize(100)
  @ArrayUnique((allocation: AllocationDto) => allocation && targetId(allocation), {
    message: '같은 청구서나 판매, AS를 두 번 넣을 수 없습니다',
  })
  @ValidateNested({ each: true })
  @Type(() => AllocationDto)
  allocations: AllocationDto[];
}
