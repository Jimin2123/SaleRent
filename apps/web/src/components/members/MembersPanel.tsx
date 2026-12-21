import { useEffect, useState } from 'react';

import { api } from '@/api/client';
import { apiErrorMessage } from '@/api/error';
import {
  INVITABLE_ROLES,
  MEMBER_ROLE_LABEL,
  MEMBER_ROLE_RANK,
  MEMBER_STATUS_LABEL,
  type Member,
  type MemberRole,
  type MemberStatus,
} from '@/api/members';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import TextButton from '@/components/ui/TextButton';
import useCurrentMember from '@/hooks/useCurrentMember';

// 직원 탭. 매니저 이상은 역할 변경·정지·퇴사를 할 수 있다
function MembersPanel() {
  const me = useCurrentMember();
  const [showLeft, setShowLeft] = useState(false);
  const [members, setMembers] = useState<Member[] | null>(null);
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let ignore = false;
    api
      .get<Member[]>('/members', { params: { status: showLeft ? 'LEFT' : undefined } })
      .then(({ data }) => {
        if (ignore) return;
        setMembers(data);
        setError('');
      })
      .catch((err: unknown) => {
        if (!ignore) setError(apiErrorMessage(err, '직원 목록을 불러오지 못했습니다'));
      });
    return () => {
      ignore = true;
    };
  }, [showLeft, version]);

  // 자기 자신, 대표, 자기보다 높은 역할은 바꿀 수 없다 (API도 막는다). 퇴사자는 다시 초대해야 한다
  const canManage = (m: Member) =>
    me.isManager &&
    m.userId !== me.userId &&
    m.role !== 'OWNER' &&
    m.status !== 'LEFT' &&
    MEMBER_ROLE_RANK[m.role] <= MEMBER_ROLE_RANK[me.role!];

  const update = async (m: Member, body: { role?: MemberRole; status?: MemberStatus }) => {
    if (
      body.status === 'LEFT' &&
      !window.confirm(`${m.name} 님을 퇴사 처리할까요? 다시 함께하려면 새로 초대해야 해요`)
    ) {
      return;
    }
    setError('');
    try {
      await api.patch(`/members/${m.id}`, body);
      setVersion((v) => v + 1);
    } catch (err) {
      setError(apiErrorMessage(err, '직원 정보를 바꾸지 못했습니다'));
    }
  };

  return (
    <Card
      title={showLeft ? '퇴사한 직원' : '직원'}
      flush
      actions={
        <Button variant="outline" aria-pressed={showLeft} onClick={() => setShowLeft(!showLeft)}>
          {showLeft ? '재직 직원 보기' : '퇴사자 보기'}
        </Button>
      }
    >
      {error && (
        <p role="alert" className="px-5 pt-4 text-sm text-red-500">
          {error}
        </p>
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500">
            <tr>
              <th className="px-4 py-3">이름</th>
              <th className="px-4 py-3">이메일</th>
              <th className="px-4 py-3">역할</th>
              <th className="px-4 py-3">상태</th>
              <th className="px-4 py-3">{showLeft ? '퇴사일' : '합류일'}</th>
              <th className="px-4 py-3">
                <span className="sr-only">관리</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {!members ? (
              <EmptyRow text="불러오는 중…" />
            ) : members.length === 0 ? (
              <EmptyRow text={showLeft ? '퇴사한 직원이 없습니다' : '직원이 없습니다'} />
            ) : (
              members.map((m) => (
                <tr key={m.id} className="border-b border-slate-100 text-slate-950 last:border-0">
                  <td className="px-4 py-3 font-medium">
                    {m.name}
                    {m.userId === me.userId && <span className="ml-1.5 text-xs text-slate-400">(나)</span>}
                  </td>
                  <td className="px-4 py-3 text-slate-500">{m.email ?? '—'}</td>
                  <td className="px-4 py-3">
                    {canManage(m) ? (
                      <select
                        aria-label={`${m.name} 역할`}
                        value={m.role}
                        onChange={(e) => void update(m, { role: e.target.value as MemberRole })}
                        className="h-8 rounded-md border border-slate-200 bg-white px-2 text-sm text-slate-950"
                      >
                        {INVITABLE_ROLES.map((role) => (
                          <option key={role} value={role}>
                            {MEMBER_ROLE_LABEL[role]}
                          </option>
                        ))}
                      </select>
                    ) : (
                      MEMBER_ROLE_LABEL[m.role]
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-md px-1.5 py-0.5 text-xs font-semibold ${
                        m.status === 'ACTIVE' ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {MEMBER_STATUS_LABEL[m.status]}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-500">
                    {new Date((showLeft && m.leftAt) || m.joinedAt).toLocaleDateString('ko-KR')}
                  </td>
                  <td className="space-x-3 px-4 py-3 text-right whitespace-nowrap">
                    {canManage(m) && (
                      <>
                        <TextButton
                          onClick={() => void update(m, { status: m.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE' })}
                          aria-label={`${m.name} ${m.status === 'ACTIVE' ? '정지' : '정지 해제'}`}
                        >
                          {m.status === 'ACTIVE' ? '정지' : '정지 해제'}
                        </TextButton>
                        <TextButton
                          onClick={() => void update(m, { status: 'LEFT' })}
                          aria-label={`${m.name} 퇴사 처리`}
                        >
                          퇴사 처리
                        </TextButton>
                      </>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function EmptyRow({ text }: { text: string }) {
  return (
    <tr>
      <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
        {text}
      </td>
    </tr>
  );
}

export default MembersPanel;
