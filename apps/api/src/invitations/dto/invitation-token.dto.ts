import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

// 초대 메일 링크에 담긴 토큰
export class InvitationTokenDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  token: string;
}
