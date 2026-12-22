import { itemFieldName, type ContractAsset, type ItemNumberField } from '@/api/rentalContracts';
import TextField from '@/components/form/TextField';

interface ItemFeeFieldProps {
  asset: ContractAsset;
  field: ItemNumberField;
  value: string;
  onChange: (value: string) => void;
  // 칸 이름별 오류
  errors: Record<string, string>;
}

// 장비 한 대의 요금 칸 하나
function ItemFeeField({ asset, field, value, onChange, errors }: ItemFeeFieldProps) {
  const { label, placeholder } = FIELDS[field];
  const name = itemFieldName(asset.id, field);
  return (
    <TextField
      label={label}
      aria-label={`${asset.assetNo} ${label}`}
      required={field === 'monthlyFee'}
      name={name}
      error={errors[name]}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      inputMode="numeric"
      placeholder={placeholder}
    />
  );
}

const FIELDS: Record<ItemNumberField, { label: string; placeholder: string }> = {
  monthlyFee: { label: '기본 임대료 (원)', placeholder: '80000' },
  monoIncluded: { label: '흑백 기본 매수', placeholder: '없으면 비워 두세요' },
  monoUnitFee: { label: '흑백 초과 단가 (원/장)', placeholder: '10' },
  colorIncluded: { label: '컬러 기본 매수', placeholder: '없으면 비워 두세요' },
  colorUnitFee: { label: '컬러 초과 단가 (원/장)', placeholder: '100' },
};

export default ItemFeeField;
