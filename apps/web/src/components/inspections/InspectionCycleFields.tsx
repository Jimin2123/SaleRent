import TextField from '@/components/form/TextField';
import InspectionMonthsField from '@/components/inspections/InspectionMonthsField';

interface InspectionCycleFieldsProps {
  months: string;
  day: string;
  onChangeMonths: (value: string) => void;
  onChangeDay: (value: string) => void;
  dayError?: string;
}

// 계약의 점검 주기와 점검할 날. 점검하지 않으면 날짜는 받지 않는다
function InspectionCycleFields({ months, day, onChangeMonths, onChangeDay, dayError }: InspectionCycleFieldsProps) {
  return (
    <>
      <InspectionMonthsField value={months} onChange={onChangeMonths} />
      {months && (
        <TextField
          label="점검일"
          name="inspectionDay"
          value={day}
          onChange={(e) => onChangeDay(e.target.value.trim())}
          inputMode="numeric"
          placeholder="예: 15 (비우면 지난 점검일 기준)"
          error={dayError}
        />
      )}
    </>
  );
}

export default InspectionCycleFields;
