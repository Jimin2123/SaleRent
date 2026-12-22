import { COUNTERS, type CounterKind, type MoveItem } from '@/api/rentalContracts';

// 출고·반납한 날과 그때의 카운터. 아직이면 —
function MoveRecord({
  item,
  kind,
}: {
  item: Omit<MoveItem, 'id' | 'monoIncluded' | 'colorIncluded'>;
  kind: CounterKind;
}) {
  const date = kind === 'start' ? item.dispatchedAt : item.returnedAt;
  if (!date) return '—';
  const counters = COUNTERS.flatMap((counter) => {
    const value = item[counter[kind]];
    return value === null ? [] : `${counter.label} ${value.toLocaleString('ko-KR')}`;
  });
  return (
    <>
      {date.slice(0, 10)}
      {counters.length > 0 && <p className="text-xs text-slate-500">{counters.join(' · ')}</p>}
    </>
  );
}

export default MoveRecord;
