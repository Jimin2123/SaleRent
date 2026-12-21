import { useState, type FormEvent } from 'react';

import { api } from '@/api/client';
import { apiErrorMessage } from '@/api/error';
import type { PartnerContact } from '@/api/partners';
import PhoneField from '@/components/form/PhoneField';
import TextField from '@/components/form/TextField';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import TextButton from '@/components/ui/TextButton';

interface PartnerContactsPanelProps {
  partnerId: string;
  contacts: PartnerContact[];
  // 저장하면 상세를 다시 불러온다
  onChanged: () => void;
}

// 상세 화면의 담당자 탭. 퇴사한 담당자는 지우지 않고 비활성으로 둔다 (지난 계약서에서 계속 보여야 해서)
function PartnerContactsPanel({ partnerId, contacts, onChanged }: PartnerContactsPanelProps) {
  // 'new'면 추가 폼, 담당자 id면 그 담당자 수정 폼
  const [editing, setEditing] = useState<string | null>(null);
  // 이름이 비면 이름 칸 아래에, 서버 오류는 표 위에 보여 준다
  const [nameError, setNameError] = useState('');
  const [error, setError] = useState('');
  const editingContact = contacts.find((c) => c.id === editing);

  const request = async (send: () => Promise<unknown>) => {
    setError('');
    try {
      await send();
      setEditing(null);
      onChanged();
    } catch (err) {
      setError(apiErrorMessage(err, '입력한 내용을 다시 확인하세요'));
    }
  };

  const update = (id: string, body: Partial<PartnerContact>) =>
    request(() => api.patch(`/partners/${partnerId}/contacts/${id}`, body));

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const field = (name: string) => String(form.get(name) ?? '').trim();
    if (!field('name')) {
      setNameError('담당자 이름을 입력하세요');
      e.currentTarget.querySelector<HTMLInputElement>('[name="name"]')?.focus();
      return;
    }
    setNameError('');
    // 추가는 빈 칸을 보내지 않고, 수정은 null로 비운다
    const empty = editingContact ? null : undefined;
    const body = {
      name: field('name'),
      title: field('title') || empty,
      department: field('department') || empty,
      phone: field('phone') || empty,
      email: field('email') || empty,
      memo: field('memo') || empty,
      // 비활성 담당자는 대표가 될 수 없어 칸을 막아 두고 보내지 않는다
      ...(editingContact?.isActive !== false && { isPrimary: form.has('isPrimary') }),
    };
    void request(() =>
      editingContact
        ? api.patch(`/partners/${partnerId}/contacts/${editingContact.id}`, body)
        : api.post(`/partners/${partnerId}/contacts`, body),
    );
  };

  return (
    <Card
      title="담당자"
      flush
      actions={
        <Button variant="outline" onClick={() => setEditing('new')} disabled={editing !== null}>
          + 담당자 추가
        </Button>
      }
    >
      {editing && (
        <form
          key={editing}
          onSubmit={handleSubmit}
          noValidate
          aria-label={editingContact ? '담당자 수정' : '담당자 추가'}
          className="space-y-3 border-b border-slate-200 p-5"
        >
          <div className="grid grid-cols-3 gap-3">
            <TextField
              label="이름"
              error={nameError}
              onChange={() => setNameError('')}
              required
              name="name"
              maxLength={50}
              defaultValue={editingContact?.name}
              placeholder="김실장"
            />
            <TextField
              label="직책"
              name="title"
              maxLength={50}
              defaultValue={editingContact?.title ?? ''}
              placeholder="행정실장"
            />
            <TextField
              label="부서"
              name="department"
              maxLength={50}
              defaultValue={editingContact?.department ?? ''}
              placeholder="행정실"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <PhoneField
              label="전화번호"
              name="phone"
              defaultValue={editingContact?.phone ?? ''}
              placeholder="010-1234-5678"
            />
            <TextField
              label="이메일"
              type="email"
              name="email"
              maxLength={255}
              defaultValue={editingContact?.email ?? ''}
              placeholder="manager@example.com"
            />
          </div>
          <TextField
            label="메모"
            name="memo"
            defaultValue={editingContact?.memo ?? ''}
            placeholder="통화 가능 시간 등"
          />
          <label className="flex w-fit cursor-pointer items-center gap-2 text-sm text-slate-950 has-disabled:cursor-not-allowed has-disabled:text-slate-400">
            <input
              type="checkbox"
              name="isPrimary"
              defaultChecked={editingContact?.isPrimary ?? contacts.every((c) => !c.isPrimary)}
              disabled={editingContact?.isActive === false}
              className="accent-indigo-500"
            />
            대표 담당자로 지정
            {editingContact?.isActive === false && ' (비활성 담당자는 대표가 될 수 없어요)'}
          </label>
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setEditing(null);
                setNameError('');
              }}
            >
              취소
            </Button>
            <Button type="submit">저장</Button>
          </div>
        </form>
      )}
      {error && (
        <p role="alert" className="px-5 pt-4 text-sm text-red-500">
          {error}
        </p>
      )}
      <table className="w-full text-left text-sm">
        <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500">
          <tr>
            <th className="px-4 py-3">이름</th>
            <th className="px-4 py-3">직책</th>
            <th className="px-4 py-3">부서</th>
            <th className="px-4 py-3">전화번호</th>
            <th className="px-4 py-3">이메일</th>
            <th className="px-4 py-3">메모</th>
            <th className="px-4 py-3">
              <span className="sr-only">관리</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {contacts.length === 0 ? (
            <tr>
              <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                등록된 담당자가 없습니다
              </td>
            </tr>
          ) : (
            contacts.map((c) => (
              <tr
                key={c.id}
                className={`border-b border-slate-100 last:border-0 ${c.isActive ? 'text-slate-950' : 'text-slate-400'}`}
              >
                <td className="px-4 py-3 font-medium">
                  {c.name}
                  {c.isPrimary && (
                    <span className="ml-2 rounded-md bg-indigo-50 px-1.5 py-0.5 text-xs font-semibold text-indigo-600">
                      대표
                    </span>
                  )}
                  {!c.isActive && (
                    <span className="ml-2 rounded-md bg-slate-100 px-1.5 py-0.5 text-xs font-semibold text-slate-500">
                      비활성
                    </span>
                  )}
                </td>
                <td className="px-4 py-3">{c.title ?? '—'}</td>
                <td className="px-4 py-3">{c.department ?? '—'}</td>
                <td className="px-4 py-3">{c.phone ?? '—'}</td>
                <td className="px-4 py-3">{c.email ?? '—'}</td>
                <td className="max-w-48 truncate px-4 py-3" title={c.memo ?? undefined}>
                  {c.memo || '—'}
                </td>
                <td className="space-x-3 px-4 py-3 text-right whitespace-nowrap">
                  <TextButton onClick={() => setEditing(c.id)} aria-label={`${c.name} 수정`}>
                    수정
                  </TextButton>
                  {c.isPrimary ? (
                    <TextButton
                      onClick={() => void update(c.id, { isPrimary: false })}
                      aria-label={`${c.name} 대표 해제`}
                    >
                      대표 해제
                    </TextButton>
                  ) : (
                    c.isActive && (
                      <TextButton
                        onClick={() => void update(c.id, { isPrimary: true })}
                        aria-label={`${c.name} 대표로 지정`}
                      >
                        대표로 지정
                      </TextButton>
                    )
                  )}
                  <TextButton
                    onClick={() => void update(c.id, { isActive: !c.isActive })}
                    aria-label={`${c.name} ${c.isActive ? '비활성' : '다시 사용'}`}
                  >
                    {c.isActive ? '비활성' : '다시 사용'}
                  </TextButton>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </Card>
  );
}

export default PartnerContactsPanel;
