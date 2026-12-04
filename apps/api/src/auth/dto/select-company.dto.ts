import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

export class SelectCompanyDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  companyId: string;
}
