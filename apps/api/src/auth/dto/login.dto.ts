import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';

export class LoginDto {
  @ApiProperty({ example: 'owner@example.com' })
  @IsEmail()
  @MaxLength(255)
  email: string;

  // 정책(8~64자)은 가입·변경 시 검사한다. 로그인에서는 길이 상한만 둬서 과도한 해시 계산을 막는다
  @ApiProperty({ example: 'password1234' })
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  password: string;
}
