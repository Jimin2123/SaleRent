import TextField from '@/components/form/TextField';

interface InspectionMonthsFieldProps {
  value: string;
  onChange: (value: string) => void;
  error?: string;
}

// 정기점검 주기(개월). 비워 두면 점검하지 않는다
function InspectionMonthsField({ value, onChange, error }: InspectionMonthsFieldProps) {
  return (
    <TextField
      label="정기점검 주기 (개월)"
      name="inspectionMonths"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      inputMode="numeric"
      placeholder="점검하지 않으면 비워 두세요"
      error={error}
    />
  );
}

export default InspectionMonthsField;
