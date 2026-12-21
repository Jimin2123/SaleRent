import type { ComponentProps } from 'react';

import TextField from '@/components/form/TextField';
import { formatPhoneNumber } from '@/utils/format';

// 입력하는 대로 전화번호에 -를 넣어 주는 칸. 값을 직접 관리하든(value) 안 하든(defaultValue) 쓸 수 있다
function PhoneField({ onChange, ...props }: ComponentProps<typeof TextField>) {
  return (
    <TextField
      inputMode="tel"
      maxLength={13}
      {...props}
      onChange={(e) => {
        e.target.value = formatPhoneNumber(e.target.value);
        onChange?.(e);
      }}
    />
  );
}

export default PhoneField;
