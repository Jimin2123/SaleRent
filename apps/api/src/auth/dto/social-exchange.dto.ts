import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class SocialExchangeDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  code: string;
}
