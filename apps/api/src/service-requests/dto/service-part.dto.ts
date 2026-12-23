import { IsInt, IsUUID, Max, Min, ValidateIf } from 'class-validator';

// AS에서 쓴 소모품 한 가지. 수량으로 관리하는 품목만 (서비스에서 확인)
export class ServicePartDto {
  @IsUUID()
  productId: string;

  @IsInt()
  @Min(1)
  @Max(100_000)
  quantity: number;

  // 받을 단가. 보내지 않으면 임대 장비의 AS는 0원, 아니면 품목의 판매가
  @ValidateIf((o: ServicePartDto) => o.unitPrice !== undefined)
  @IsInt()
  @Min(0)
  @Max(2_147_483_647)
  unitPrice?: number;
}
