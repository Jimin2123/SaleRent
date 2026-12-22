import { BadRequestException } from '@nestjs/common';

import type { Counters, MeteredItem } from '../interfaces/meter-reading.interface.js';

// 검침하는 색의 카운터가 빠지면 초과 요금을 계산할 수 없다
export function assertCounters(item: MeteredItem, counters: Counters) {
  if (
    (item.monoIncluded === null) !== (counters.mono == null) ||
    (item.colorIncluded === null) !== (counters.color == null)
  ) {
    throw new BadRequestException('검침하는 색의 카운터만 빠짐없이 넣어야 합니다');
  }
}

// 카운터는 늘기만 한다. 한 색이라도 앞 값보다 작으면 true
export function isCounterBelow(counters: Counters, previous: Counters): boolean {
  return (counters.mono ?? 0) < (previous.mono ?? 0) || (counters.color ?? 0) < (previous.color ?? 0);
}
