import { IsUUID } from 'class-validator';

export class ListRentedItemsDto {
  @IsUUID()
  partnerId: string;
}
