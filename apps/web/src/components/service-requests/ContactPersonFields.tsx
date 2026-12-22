import { useState } from 'react';

import type { PartnerContact } from '@/api/partners';
import PhoneField from '@/components/form/PhoneField';
import TextField from '@/components/form/TextField';
import { formatPhoneNumber } from '@/utils/format';

interface ContactPersonFieldsProps {
  // 거래처에 저장해 둔 담당자
  contacts: PartnerContact[];
  defaultName: string;
  defaultPhone: string;
}

// 연락할 사람. 저장해 둔 담당자를 고르면 이름과 전화번호가 채워지고, 직접 쓰거나 고쳐도 된다
function ContactPersonFields({ contacts, defaultName, defaultPhone }: ContactPersonFieldsProps) {
  const [name, setName] = useState(defaultName);
  const [phone, setPhone] = useState(defaultPhone);
  const active = contacts.filter((contact) => contact.isActive);
  // 채운 값을 고치면 직접 입력으로 바뀐다
  const picked = active.find((contact) => contact.name === name && phoneOf(contact) === phone);

  const pick = (id: string) => {
    const contact = active.find((c) => c.id === id);
    setName(contact?.name ?? '');
    setPhone(contact ? phoneOf(contact) : '');
  };

  return (
    <div className="grid gap-4 md:grid-cols-2">
      {active.length > 0 && (
        <label className="block space-y-2 md:col-span-2">
          <span className="block text-sm leading-none font-medium text-slate-950">거래처 담당자</span>
          <select
            value={picked?.id ?? ''}
            onChange={(e) => pick(e.target.value)}
            className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-950"
          >
            <option value="">직접 입력</option>
            {active.map((contact) => (
              <option key={contact.id} value={contact.id}>
                {[contact.name, contact.department, contact.title, contact.phone].filter(Boolean).join(' · ')}
              </option>
            ))}
          </select>
        </label>
      )}
      <TextField
        label="이름"
        name="contactName"
        value={name}
        onChange={(e) => setName(e.target.value)}
        maxLength={50}
      />
      <PhoneField label="전화번호" name="contactPhone" value={phone} onChange={(e) => setPhone(e.target.value)} />
    </div>
  );
}

function phoneOf(contact: PartnerContact) {
  return formatPhoneNumber(contact.phone ?? '');
}

export default ContactPersonFields;
