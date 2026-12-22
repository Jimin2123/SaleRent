// GET /company/bank-accounts 항목. 거래처에게 돈을 받는 우리 회사 계좌
export interface BankAccount {
  id: string;
  bankName: string;
  accountNumber: string;
  accountHolder: string;
  alias: string | null;
  isPrimary: boolean;
  isActive: boolean;
}

// 은행 칸에서 고를 수 있는 이름. 여기 없으면 직접 입력한다
export const BANK_NAMES = [
  '국민은행',
  '신한은행',
  '우리은행',
  '하나은행',
  '농협은행',
  '기업은행',
  '카카오뱅크',
  '토스뱅크',
  '케이뱅크',
  'SC제일은행',
  '한국씨티은행',
  'iM뱅크',
  '부산은행',
  '경남은행',
  '광주은행',
  '전북은행',
  '제주은행',
  '산업은행',
  '수협은행',
  '새마을금고',
  '신협',
  '지역농축협',
  '저축은행',
  '우체국',
];
