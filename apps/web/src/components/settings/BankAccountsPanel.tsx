import { useState } from 'react';

import type { BankAccount } from '@/api/bankAccounts';
import { api } from '@/api/client';
import { apiErrorMessage } from '@/api/error';
import BankAccountForm from '@/components/settings/BankAccountForm';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import EmptyRow from '@/components/ui/EmptyRow';
import TextButton from '@/components/ui/TextButton';
import useCurrentMember from '@/hooks/useCurrentMember';
import useFetch from '@/hooks/useFetch';

// 우리 회사의 입금 계좌. 직원은 보기만 하고, 추가와 수정은 매니저 이상 (API도 막는다)
// 더 쓰지 않는 계좌는 지우지 않고 사용 중지한다 (지난 입금 기록에서 계속 보여야 해서)
function BankAccountsPanel() {
  const { isManager } = useCurrentMember();
  const { data: accounts, error, reload } = useFetch<BankAccount[]>(PATH, {}, '입금 계좌를 불러오지 못했습니다');
  // 'new'면 추가 폼, 계좌 id면 그 계좌 수정 폼
  const [editing, setEditing] = useState<string | null>(null);
  const [requestError, setRequestError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const editingAccount = accounts?.find((account) => account.id === editing);

  const request = async (send: () => Promise<unknown>) => {
    setRequestError('');
    setSubmitting(true);
    try {
      await send();
      setEditing(null);
      reload();
    } catch (err) {
      setRequestError(apiErrorMessage(err, '입력한 내용을 다시 확인하세요'));
    } finally {
      setSubmitting(false);
    }
  };
  const update = (id: string, body: Partial<BankAccount>) => request(() => api.patch(`${PATH}/${id}`, body));

  const open = (id: string | null) => {
    setEditing(id);
    setRequestError('');
  };

  return (
    <Card
      title="입금 계좌"
      flush
      actions={
        isManager && (
          <Button variant="outline" onClick={() => open('new')} disabled={!accounts || editing !== null}>
            + 계좌 추가
          </Button>
        )
      }
    >
      {editing && (
        <BankAccountForm
          key={editing}
          account={editingAccount}
          submitting={submitting}
          onCancel={() => open(null)}
          onSubmit={(body) =>
            void (editingAccount ? update(editingAccount.id, body) : request(() => api.post(PATH, body)))
          }
        />
      )}
      {(error || requestError) && (
        <p role="alert" className="px-5 py-4 text-sm text-red-500">
          {error || requestError}
        </p>
      )}
      {!accounts && !error && <p className="p-5 text-sm text-slate-500">불러오는 중…</p>}
      {accounts && (
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500">
            <tr>
              <th className="px-4 py-3">은행</th>
              <th className="px-4 py-3">계좌번호</th>
              <th className="px-4 py-3">예금주</th>
              <th className="px-4 py-3">별칭</th>
              {isManager && (
                <th className="px-4 py-3">
                  <span className="sr-only">관리</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {accounts.length === 0 && (
              <EmptyRow colSpan={isManager ? 5 : 4} text="거래처에게 돈을 받는 계좌를 등록해 두세요" />
            )}
            {accounts.map((account) => {
              const name = `${account.bankName} ${account.accountNumber}`;
              return (
                <tr
                  key={account.id}
                  className={`border-b border-slate-100 last:border-0 ${account.isActive ? 'text-slate-950' : 'text-slate-400'}`}
                >
                  <td className="px-4 py-3 font-medium">
                    {account.bankName}
                    {account.isPrimary && (
                      <span className="ml-2 rounded-md bg-indigo-50 px-1.5 py-0.5 text-xs font-semibold text-indigo-600">
                        기본
                      </span>
                    )}
                    {!account.isActive && (
                      <span className="ml-2 rounded-md bg-slate-100 px-1.5 py-0.5 text-xs font-semibold text-slate-500">
                        사용 중지
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 tabular-nums">{account.accountNumber}</td>
                  <td className="px-4 py-3">{account.accountHolder}</td>
                  <td className="px-4 py-3">{account.alias || '—'}</td>
                  {isManager && (
                    <td className="space-x-3 px-4 py-3 text-right whitespace-nowrap">
                      {account.isActive && !account.isPrimary && (
                        <TextButton
                          onClick={() => void update(account.id, { isPrimary: true })}
                          disabled={submitting}
                          aria-label={`${name} 기본으로`}
                        >
                          기본으로
                        </TextButton>
                      )}
                      <TextButton onClick={() => open(account.id)} aria-label={`${name} 수정`}>
                        수정
                      </TextButton>
                      <TextButton
                        onClick={() => void update(account.id, { isActive: !account.isActive })}
                        disabled={submitting}
                        aria-label={`${name} ${account.isActive ? '사용 중지' : '다시 사용'}`}
                      >
                        {account.isActive ? '사용 중지' : '다시 사용'}
                      </TextButton>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </Card>
  );
}

const PATH = '/company/bank-accounts';

export default BankAccountsPanel;
