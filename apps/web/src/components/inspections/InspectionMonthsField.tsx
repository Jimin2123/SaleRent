import { INSPECTION_CYCLES, inspectionCycleLabel } from '@/api/inspections';

interface InspectionMonthsFieldProps {
  // 개월 수. 빈 값이면 점검하지 않는다
  value: string;
  onChange: (value: string) => void;
}

// 정기점검 주기 고르기. 목록에 없는 개월 수로 저장된 계약이면 그 값도 보여 준다
function InspectionMonthsField({ value, onChange }: InspectionMonthsFieldProps) {
  const isListed = !value || INSPECTION_CYCLES.some(({ months }) => String(months) === value);

  return (
    <label className="block space-y-2">
      <span className="block text-sm leading-none font-medium text-slate-950">정기점검 주기</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-950"
      >
        <option value="">점검 안 함</option>
        {INSPECTION_CYCLES.map(({ months, label, hint }) => (
          <option key={months} value={months}>
            {label}
            {hint && ` (${hint})`}
          </option>
        ))}
        {!isListed && <option value={value}>{inspectionCycleLabel(Number(value))}</option>}
      </select>
    </label>
  );
}

export default InspectionMonthsField;
