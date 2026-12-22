import {
  counterFieldName,
  meteredCounters,
  previousCounter,
  type CounterKind,
  type MoveItem,
} from '@/api/rentalContracts';
import TextField from '@/components/form/TextField';

interface CounterFieldsProps {
  // 요금 줄. 검침하는 색만 칸이 보인다
  item: MoveItem;
  // 카운터를 읽은 장비. 교체할 때 새로 나가는 장비는 item의 장비와 다르다
  assetNo: string;
  kind: CounterKind;
  // 칸 이름별 오류
  errors: Record<string, string>;
}

// 출고·반납할 때 읽은 카운터 칸
function CounterFields({ item, assetNo, kind, errors }: CounterFieldsProps) {
  const counters = meteredCounters(item);
  if (counters.length === 0) return <p className="text-sm text-slate-500">검침하지 않는 장비예요</p>;
  return (
    <div className="grid grid-cols-2 gap-3">
      {counters.map((counter) => {
        const { color, label } = counter;
        const name = counterFieldName(item.id, kind, color);
        const previous = previousCounter(item, kind, counter);
        return (
          <TextField
            key={name}
            name={name}
            label={`${label} 카운터`}
            aria-label={`${assetNo} ${label} 카운터`}
            required
            inputMode="numeric"
            placeholder={
              previous ? `${previous.label} ${previous.value.toLocaleString('ko-KR')}` : '장비에 표시된 숫자'
            }
            error={errors[name]}
          />
        );
      })}
    </div>
  );
}

export default CounterFields;
