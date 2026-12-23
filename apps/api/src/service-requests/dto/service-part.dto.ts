import { IsInt, IsUUID, Max, Min } from 'class-validator';

// AS에서 쓴 소모품 한 가지. 수량으로 관리하는 품목만 (서비스에서 확인)
export class ServicePartDto {
  @IsUUID()
  productId: string;

  @IsInt()
  @Min(1)
  @Max(100_000)
  quantity: number;
}
