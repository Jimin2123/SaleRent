import { OmitType } from '@nestjs/swagger';

import { ServicePartDto } from '../../service-requests/dto/service-part.dto.js';

// 점검하면서 쓴 소모품. 무상이라 단가를 받지 않는다. 고친 것의 값을 받으려면 AS에서 적는다
export class InspectionPartDto extends OmitType(ServicePartDto, ['unitPrice']) {}
