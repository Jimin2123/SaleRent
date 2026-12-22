import Button from '@/components/ui/Button';
import { monthLabel, shiftMonth, thisMonth } from '@/utils/month';

// 달을 앞뒤로 옮긴다. 이번 달보다 뒤로는 못 간다
function MonthPicker({ month, onChange }: { month: string; onChange: (month: string) => void }) {
  return (
    <div className="flex items-center gap-2">
      <Button variant="outline" aria-label="이전 달" onClick={() => onChange(shiftMonth(month, -1))}>
        ‹
      </Button>
      <h2 className="min-w-28 text-center text-base font-bold text-slate-900">{monthLabel(month)}</h2>
      <Button
        variant="outline"
        aria-label="다음 달"
        disabled={month >= thisMonth()}
        onClick={() => onChange(shiftMonth(month, 1))}
      >
        ›
      </Button>
    </div>
  );
}

export default MonthPicker;
