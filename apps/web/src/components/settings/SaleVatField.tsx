import ChoiceOption from '@/components/form/ChoiceOption';

interface SaleVatFieldProps {
  // 아직 모르면 undefined (회사 설정을 불러오는 중)
  value: boolean | undefined;
  onChange: (value: boolean) => void;
}

// 판매 단가에 부가세가 들어 있는지 고르기
function SaleVatField({ value, onChange }: SaleVatFieldProps) {
  return (
    <fieldset>
      <legend className="mb-2 block text-sm leading-none font-medium text-slate-950">판매 단가</legend>
      <div className="grid grid-cols-2 gap-2">
        <ChoiceOption
          type="radio"
          name="saleVatIncluded"
          label="부가세 별도"
          checked={value === false}
          onChange={() => onChange(false)}
        />
        <ChoiceOption
          type="radio"
          name="saleVatIncluded"
          label="부가세 포함"
          checked={value === true}
          onChange={() => onChange(true)}
        />
      </div>
      {value !== undefined && (
        <p className="mt-2 text-sm text-slate-500">
          예: 단가 10,000원에 팔면 받을 돈은 {value ? '10,000원' : '11,000원'}이에요. 이미 등록한 판매는 바뀌지 않아요
        </p>
      )}
    </fieldset>
  );
}

export default SaleVatField;
