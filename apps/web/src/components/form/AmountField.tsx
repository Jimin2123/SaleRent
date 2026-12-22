import type { ComponentProps } from 'react';

import TextField from '@/components/form/TextField';
import { formatAmount } from '@/utils/format';

type AmountFieldProps = Omit<ComponentProps<typeof TextField>, 'value' | 'defaultValue'> & {
  value?: string | number;
  defaultValue?: string | number;
};

// 입력하는 대로 천 단위 쉼표를 넣어 주는 칸. 값을 직접 관리하든(value) 안 하든(defaultValue) 쓸 수 있다
function AmountField({ value, defaultValue, onChange, ...props }: AmountFieldProps) {
  return (
    <TextField
      inputMode="numeric"
      {...props}
      {...(value !== undefined && { value: formatAmount(String(value)) })}
      {...(defaultValue !== undefined && { defaultValue: formatAmount(String(defaultValue)) })}
      onChange={(e) => {
        const input = e.target;
        const formatted = formatAmount(input.value);
        if (formatted !== input.value) {
          // 가운데 숫자를 고칠 때 커서가 끝으로 튀지 않게, 커서 앞의 숫자 개수를 맞춘다
          const digits = input.value.slice(0, input.selectionStart ?? undefined).replace(/,/g, '').length;
          let caret = 0;
          for (let count = 0; count < digits && caret < formatted.length; caret++) {
            if (formatted[caret] !== ',') count++;
          }
          input.value = formatted;
          input.setSelectionRange(caret, caret);
        }
        onChange?.(e);
      }}
    />
  );
}

export default AmountField;
