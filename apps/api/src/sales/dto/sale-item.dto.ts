import { IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';

// 한 대씩 관리하는 품목은 assetId로, 나머지는 productId로 고른다. 둘 중 하나만 (서비스에서 확인)
export class SaleItemDto {
  @IsOptional()
  @IsUUID()
  productId?: string;

  @IsOptional()
  @IsUUID()
  assetId?: string;

  // 장비면 1 (서비스에서 확인)
  @IsInt()
  @Min(1)
  @Max(100_000)
  quantity: number;

  // 원 단위. 무상이면 0
  @IsInt()
  @Min(0)
  @Max(2_147_483_647)
  unitPrice: number;
}
