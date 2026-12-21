import { useCallback, useRef, useState, type FormEvent } from 'react';

import { api } from '@/api/client';
import { apiErrorMessage } from '@/api/error';
import type { PartnerSite } from '@/api/partners';
import TextField from '@/components/form/TextField';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import TextButton from '@/components/ui/TextButton';
import usePostcode, { type PostcodeResult } from '@/hooks/usePostcode';
import { savedPostcode } from '@/utils/postcode';

interface PartnerSitesPanelProps {
  partnerId: string;
  sites: PartnerSite[];
  // 저장하면 상세를 다시 불러온다
  onChanged: () => void;
}

// 상세 화면의 장소 탭 (설치·배송 장소). 더 쓰지 않는 장소는 지우지 않고 비활성으로 둔다
function PartnerSitesPanel({ partnerId, sites, onChanged }: PartnerSitesPanelProps) {
  // 'new'면 추가 폼, 장소 id면 그 장소 수정 폼
  const [editing, setEditing] = useState<string | null>(null);
  const [postcode, setPostcode] = useState<PostcodeResult | null>(null);
  // 이름이 비면 이름 칸 아래에, 서버 오류는 표 위에 보여 준다
  const [nameError, setNameError] = useState('');
  const [error, setError] = useState('');
  const addressDetailRef = useRef<HTMLInputElement>(null);
  const editingSite = sites.find((s) => s.id === editing);

  const openPostcode = usePostcode(
    useCallback((result: PostcodeResult) => {
      setPostcode(result);
      addressDetailRef.current?.focus();
    }, []),
  );

  const startEditing = (site?: PartnerSite) => {
    setEditing(site?.id ?? 'new');
    setPostcode(site ? savedPostcode(site) : null);
    setError('');
  };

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

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const field = (name: string) => String(form.get(name) ?? '').trim();
    if (!field('name')) {
      setNameError('장소 이름을 입력하세요');
      e.currentTarget.querySelector<HTMLInputElement>('[name="name"]')?.focus();
      return;
    }
    setNameError('');
    // 추가는 빈 칸을 보내지 않고, 수정은 null로 비운다
    const empty = editingSite ? null : undefined;
    const body = {
      name: field('name'),
      ...(postcode && {
        zonecode: postcode.zonecode,
        address: postcode.address,
        roadAddress: postcode.roadAddress || empty,
        jibunAddress: postcode.jibunAddress || empty,
        buildingName: postcode.buildingName || empty,
        addressDetail: field('addressDetail') || empty,
      }),
      memo: field('memo') || empty,
    };
    void request(() =>
      editingSite
        ? api.patch(`/partners/${partnerId}/sites/${editingSite.id}`, body)
        : api.post(`/partners/${partnerId}/sites`, body),
    );
  };

  return (
    <Card
      title="장소"
      flush
      actions={
        <Button variant="outline" onClick={() => startEditing()} disabled={editing !== null}>
          + 장소 추가
        </Button>
      }
    >
      {editing && (
        <form
          key={editing}
          onSubmit={handleSubmit}
          noValidate
          aria-label={editingSite ? '장소 수정' : '장소 추가'}
          className="space-y-3 border-b border-slate-200 p-5"
        >
          <TextField
            label="장소 이름"
            error={nameError}
            onChange={() => setNameError('')}
            required
            name="name"
            maxLength={100}
            defaultValue={editingSite?.name}
            placeholder="본관 2층 교무실"
          />
          <div className="space-y-2">
            <div className="flex gap-2">
              <div className="w-28">
                <TextField value={postcode?.zonecode ?? ''} placeholder="우편번호" readOnly aria-label="우편번호" />
              </div>
              <Button variant="outline" onClick={openPostcode}>
                주소 검색
              </Button>
            </div>
            <TextField value={postcode?.address ?? ''} placeholder="기본주소" readOnly aria-label="기본주소" />
            <TextField
              ref={addressDetailRef}
              name="addressDetail"
              maxLength={255}
              defaultValue={editingSite?.addressDetail ?? ''}
              placeholder="상세주소"
              aria-label="상세주소"
              disabled={!postcode}
            />
          </div>
          <TextField label="메모" name="memo" defaultValue={editingSite?.memo ?? ''} placeholder="출입 방법 등" />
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
            <th className="px-4 py-3">장소 이름</th>
            <th className="px-4 py-3">주소</th>
            <th className="px-4 py-3">메모</th>
            <th className="px-4 py-3">
              <span className="sr-only">관리</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {sites.length === 0 ? (
            <tr>
              <td colSpan={4} className="px-4 py-8 text-center text-slate-500">
                등록된 장소가 없습니다
              </td>
            </tr>
          ) : (
            sites.map((s) => (
              <tr
                key={s.id}
                className={`border-b border-slate-100 last:border-0 ${s.isActive ? 'text-slate-950' : 'text-slate-400'}`}
              >
                <td className="px-4 py-3 font-medium">
                  {s.name}
                  {!s.isActive && (
                    <span className="ml-2 rounded-md bg-slate-100 px-1.5 py-0.5 text-xs font-semibold text-slate-500">
                      비활성
                    </span>
                  )}
                </td>
                <td className="px-4 py-3">{[s.address, s.addressDetail].filter(Boolean).join(' ') || '—'}</td>
                <td className="px-4 py-3">{s.memo || '—'}</td>
                <td className="space-x-3 px-4 py-3 text-right whitespace-nowrap">
                  <TextButton onClick={() => startEditing(s)} aria-label={`${s.name} 수정`}>
                    수정
                  </TextButton>
                  <TextButton
                    onClick={() =>
                      void request(() => api.patch(`/partners/${partnerId}/sites/${s.id}`, { isActive: !s.isActive }))
                    }
                    aria-label={`${s.name} ${s.isActive ? '비활성' : '다시 사용'}`}
                  >
                    {s.isActive ? '비활성' : '다시 사용'}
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

export default PartnerSitesPanel;
