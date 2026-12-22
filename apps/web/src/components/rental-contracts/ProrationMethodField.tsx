import { PRORATION_METHOD_LABEL, type ProrationMethod } from '@/api/rentalContracts';
import ChoiceOption from '@/components/form/ChoiceOption';

interface ProrationMethodFieldProps {
  // 아직 모르면 undefined (회사 설정을 불러오는 중)
  value: ProrationMethod | undefined;
  onChange: (value: ProrationMethod) => void;
}

// 달 중간에 시작하거나 끝난 장비의 계산 방식 고르기. 회사 설정과 계약에서 함께 쓴다
function ProrationMethodField({ value, onChange }: ProrationMethodFieldProps) {
  return (
    <fieldset>
      <legend className="mb-2 block text-sm leading-none font-medium text-slate-950">
        달 중간에 시작하거나 끝난 장비
      </legend>
      <div className="grid grid-cols-2 gap-2">
        {Object.entries(PRORATION_METHOD_LABEL).map(([method, label]) => (
          <ChoiceOption
            key={method}
            type="radio"
            name="prorationMethod"
            value={method}
            label={label}
            checked={value === method}
            onChange={() => onChange(method as ProrationMethod)}
          />
        ))}
      </div>
      {value && (
        <p className="mt-2 text-sm text-slate-500">
          예: 월 90,000원 장비를 30일인 달의 16일에 출고하면{' '}
          {value === 'DAILY' ? '15일 치 45,000원을 받아요' : '한 달 치 90,000원을 받아요'}. 기본 매수도 같은 방식이에요
        </p>
      )}
    </fieldset>
  );
}

export default ProrationMethodField;
