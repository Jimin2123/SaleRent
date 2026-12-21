import { Matches } from 'class-validator';

export class FindDuplicatesDto {
  @Matches(/^[0-9]{10}$/, { message: 'businessRegistrationNo는 숫자 10자리여야 합니다' })
  businessRegistrationNo: string;
}
