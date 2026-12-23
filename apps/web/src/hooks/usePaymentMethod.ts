import { useState } from 'react';

import type { BankAccount } from '@/api/bankAccounts';
import type { PaymentMethod } from '@/api/partners';
import useFetch from '@/hooks/useFetch';

// 돈을 받은 방법과 우리 계좌. 고르기 전에는 기본 계좌이고, 현금은 계좌로 들어오지 않아 비워 둔다
function usePaymentMethod() {
  const { data } = useFetch<BankAccount[]>('/company/bank-accounts', {}, '');
  const [method, setMethod] = useState<PaymentMethod>('BANK_TRANSFER');
  const [pickedAccount, setPickedAccount] = useState<string>();

  const accounts = data?.filter((account) => account.isActive) ?? [];
  const primaryId = accounts.find((account) => account.isPrimary)?.id ?? '';
  const bankAccountId = pickedAccount ?? (method === 'CASH' ? '' : primaryId);

  return { method, setMethod, accounts, bankAccountId, setPickedAccount };
}

export default usePaymentMethod;
