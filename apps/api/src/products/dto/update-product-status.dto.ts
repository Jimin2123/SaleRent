import { IsEnum } from 'class-validator';

import { ProductStatus } from '../../generated/prisma/enums.js';

export class UpdateProductStatusDto {
  @IsEnum(ProductStatus)
  status: ProductStatus;
}
