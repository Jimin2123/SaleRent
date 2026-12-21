import { contactNameKey, emptyContact, type ContactDraft } from '@/api/partners';
import PhoneField from '@/components/form/PhoneField';
import TextField from '@/components/form/TextField';
import Button from '@/components/ui/Button';

interface ContactsEditorProps {
  contacts: ContactDraft[];
  primaryKey: number | null;
  onChange: (contacts: ContactDraft[]) => void;
  onPrimaryChange: (key: number) => void;
  // 칸 이름별 오류. 담당자 이름 칸 아래에 보여 준다
  nameErrors: Record<string, string>;
}

// 거래처 쪽 담당자 여러 명을 입력한다. 대표는 한 명만 고를 수 있다
// 칸 이름은 거래처 칸(이름·전화 등)과 겹쳐서 화면 읽기용 이름에 "담당자 N"을 붙인다
function ContactsEditor({ contacts, primaryKey, onChange, onPrimaryChange, nameErrors }: ContactsEditorProps) {
  const update = (key: number, field: keyof Omit<ContactDraft, 'key'>, value: string) =>
    onChange(contacts.map((c) => (c.key === key ? { ...c, [field]: value } : c)));

  const add = () => onChange([...contacts, emptyContact(Math.max(0, ...contacts.map((c) => c.key)) + 1)]);

  return (
    <div className="space-y-3">
      {contacts.map((c, i) => (
        <fieldset
          key={c.key}
          aria-label={`담당자 ${i + 1}`}
          className="space-y-3 rounded-lg border border-slate-200 p-4"
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-950">담당자 {i + 1}</span>
            <div className="flex items-center gap-3">
              <label className="flex cursor-pointer items-center gap-1.5 text-sm text-slate-700">
                <input
                  type="radio"
                  name="primaryContact"
                  checked={primaryKey === c.key}
                  onChange={() => onPrimaryChange(c.key)}
                  className="accent-indigo-500"
                />
                대표 담당자
              </label>
              <button
                type="button"
                onClick={() => onChange(contacts.filter((x) => x.key !== c.key))}
                className="text-sm text-slate-500 hover:text-red-500"
                aria-label={`담당자 ${i + 1} 삭제`}
              >
                삭제
              </button>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <TextField
              label="이름"
              name={contactNameKey(c.key)}
              error={nameErrors[contactNameKey(c.key)]}
              aria-label={`담당자 ${i + 1} 이름`}
              required
              value={c.name}
              onChange={(e) => update(c.key, 'name', e.target.value)}
              maxLength={50}
              placeholder="김실장"
            />
            <TextField
              label="직책"
              aria-label={`담당자 ${i + 1} 직책`}
              value={c.title}
              onChange={(e) => update(c.key, 'title', e.target.value)}
              maxLength={50}
              placeholder="행정실장"
            />
            <TextField
              label="부서"
              aria-label={`담당자 ${i + 1} 부서`}
              value={c.department}
              onChange={(e) => update(c.key, 'department', e.target.value)}
              maxLength={50}
              placeholder="행정실"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <PhoneField
              label="전화번호"
              aria-label={`담당자 ${i + 1} 전화번호`}
              value={c.phone}
              onChange={(e) => update(c.key, 'phone', e.target.value)}
              placeholder="010-1234-5678"
            />
            <TextField
              label="이메일"
              aria-label={`담당자 ${i + 1} 이메일`}
              type="email"
              value={c.email}
              onChange={(e) => update(c.key, 'email', e.target.value)}
              maxLength={255}
              placeholder="manager@example.com"
            />
          </div>
        </fieldset>
      ))}
      <Button variant="outline" onClick={add} className="w-full">
        + 담당자 추가
      </Button>
    </div>
  );
}

export default ContactsEditor;
