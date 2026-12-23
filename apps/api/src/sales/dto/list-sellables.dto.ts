import { PickType } from '@nestjs/swagger';

import { ListSalesDto } from './list-sales.dto.js';

// 품목명·규격, 자산 관리번호·시리얼 중 하나에 들어 있으면 찾는다
export class ListSellablesDto extends PickType(ListSalesDto, ['q', 'size']) {}
