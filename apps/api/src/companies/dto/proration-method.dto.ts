import { IsEnum } from 'class-validator';

import { ProrationMethod } from '../../generated/prisma/enums.js';

// 달 중간에 시작하거나 끝난 장비를 계산하는 방식. 회사 기본값과 계약 값에 함께 쓴다
export class ProrationMethodDto {
  @IsEnum(ProrationMethod)
  prorationMethod: ProrationMethod;
}
