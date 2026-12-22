import { useId, useState, type FormEvent } from 'react';

import { BANK_NAMES, type BankAccount } from '@/api/bankAccounts';
import TextField from '@/components/form/TextField';
import Button from '@/components/ui/Button';

interface BankAccountFormProps {
  // 없으면 새 계좌
  account?: BankAccount;
  submitting: boolean;
  onSubmit: (body: Pick<BankAccount, 'bankName' | 'accountNumber' | 'accountHolder' | 'alias'>) => void;
  onCancel: () => void;
}

// 입금 계좌 추가·수정 폼. 은행은 목록에서 고르거나 직접 입력한다
function BankAccountForm({ account, submitting, onSubmit, onCancel }: BankAccountFormProps) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const bankListId = useId();
  const clearError = (name: string) => setErrors((prev) => ({ ...prev, [name]: '' }));

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const field = (name: string) => String(form.get(name) ?? '').trim();
    const found: Record<string, string> = {};
    if (!field('bankName')) found.bankName = '은행을 고르거나 입력하세요';
    if (!field('accountNumber')) found.accountNumber = '계좌번호를 입력하세요';
    else if (!/^[0-9]+(-[0-9]+)*$/.test(field('accountNumber'))) {
      found.accountNumber = '숫자와 하이픈(-)만 입력하세요';
    }
    if (!field('accountHolder')) found.accountHolder = '예금주를 입력하세요';
    setErrors(found);
    const [first] = Object.keys(found);
    if (first) {
      e.currentTarget.querySelector<HTMLInputElement>(`[name="${first}"]`)?.focus();
      return;
    }
    onSubmit({
      bankName: field('bankName'),
      accountNumber: field('accountNumber'),
      accountHolder: field('accountHolder'),
      alias: field('alias') || null,
    });
  };

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      aria-label={account ? '계좌 수정' : '계좌 추가'}
      className="space-y-3 border-b border-slate-200 p-5"
    >
      <div className="grid gap-3 md:grid-cols-2">
        <TextField
          label="은행"
          required
          name="bankName"
          list={bankListId}
          autoComplete="off"
          maxLength={30}
          defaultValue={account?.bankName}
          placeholder="고르거나 직접 입력"
          error={errors.bankName}
          onChange={() => clearError('bankName')}
        />
        <datalist id={bankListId}>
          {BANK_NAMES.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
        <TextField
          label="계좌번호"
          required
          name="accountNumber"
          autoComplete="off"
          maxLength={30}
          defaultValue={account?.accountNumber}
          placeholder="123-45-678901"
          error={errors.accountNumber}
          onChange={() => clearError('accountNumber')}
        />
        <TextField
          label="예금주"
          required
          name="accountHolder"
          autoComplete="off"
          maxLength={50}
          defaultValue={account?.accountHolder}
          placeholder="렌탈회사"
          error={errors.accountHolder}
          onChange={() => clearError('accountHolder')}
        />
        <TextField
          label="별칭"
          name="alias"
          autoComplete="off"
          maxLength={50}
          defaultValue={account?.alias ?? ''}
          placeholder="렌탈료 전용"
        />
      </div>
      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={onCancel}>
          취소
        </Button>
        <Button type="submit" disabled={submitting}>
          저장
        </Button>
      </div>
    </form>
  );
}

export default BankAccountForm;
