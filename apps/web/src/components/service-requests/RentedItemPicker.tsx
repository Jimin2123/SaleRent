import { useId } from 'react';

import { rentalItemLabel, type RentedItem, type ServiceRentalItem } from '@/api/serviceRequests';
import FieldError from '@/components/form/FieldError';

interface RentedItemPickerProps {
  items: (RentedItem | ServiceRentalItem)[];
  // 계약 줄 id. 임대 장비가 아니면 '', 아직 안 골랐으면 null
  value: string | null;
  onChange: (value: string) => void;
  error?: string;
}

// 고장 난 장비 고르기. 거래처에 나가 있는 장비를 모두 보여 주고 하나를 고른다
function RentedItemPicker({ items, value, onChange, error }: RentedItemPickerProps) {
  const errorId = useId();
  const options = [
    ...items.map((item) => ({ id: item.id, label: rentalItemLabel(item) })),
    { id: '', label: '우리가 빌려준 장비가 아니에요' },
  ];

  return (
    <fieldset className="space-y-2" aria-describedby={error ? errorId : undefined}>
      <legend className="mb-2 text-sm leading-none font-medium text-slate-950">
        고장 난 장비 <span className="text-red-500">*</span>
      </legend>
      {items.length === 0 && <p className="text-sm text-slate-500">이 거래처에 나가 있는 임대 장비가 없어요</p>}
      <div className="max-h-72 divide-y divide-slate-100 overflow-y-auto rounded-md border border-slate-200">
        {options.map((option) => (
          <label
            key={option.id}
            className="flex min-h-10 cursor-pointer items-center gap-3 px-3 py-2 text-sm text-slate-950 hover:bg-slate-50 has-checked:bg-indigo-50"
          >
            <input
              type="radio"
              name="rentalItemId"
              value={option.id}
              checked={value === option.id}
              onChange={() => onChange(option.id)}
              className="size-4 flex-none accent-indigo-500"
            />
            {option.label}
          </label>
        ))}
      </div>
      {error && <FieldError id={errorId}>{error}</FieldError>}
    </fieldset>
  );
}

export default RentedItemPicker;
