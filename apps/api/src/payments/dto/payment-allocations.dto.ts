import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayUnique, IsArray, IsInt, IsUUID, Max, Min, ValidateNested } from 'class-validator';

export class AllocationDto {
  @IsUUID()
  invoiceId: string;

  @IsInt()
  @Min(1)
  @Max(2_147_483_647)
  amount: number;
}

// 받은 돈을 어느 청구서에 얼마 쓸지. 합계가 입금액보다 적으면 나머지는 거래처에 남는다
export class PaymentAllocationsDto {
  @IsArray()
  @ArrayMaxSize(100)
  @ArrayUnique((allocation: AllocationDto) => allocation?.invoiceId, {
    message: '같은 청구서를 두 번 넣을 수 없습니다',
  })
  @ValidateNested({ each: true })
  @Type(() => AllocationDto)
  allocations: AllocationDto[];
}
