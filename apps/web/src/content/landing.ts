// 비로그인 메인(소개) 화면의 문구. 화면 구성은 components/landing/*, 문구는 여기서만 고친다

// 헤더의 섹션 이동 링크. id는 각 섹션의 id와 같아야 한다
export const LANDING_NAV = [
  { id: 'features', label: '기능' },
  { id: 'how', label: '시작 방법' },
  { id: 'pricing', label: '요금' },
  { id: 'faq', label: '자주 묻는 질문' },
];

export const HERO = {
  eyebrow: '복합기·프린터 렌탈·판매 업체용',
  title: '렌탈 계약부터 검침, 월 청구까지\n한 화면에서 관리합니다',
  description:
    '엑셀과 수기 장부에 흩어진 계약, 장비, 검침, 미수를 SaleRent 하나로 옮기세요. 카운터를 입력하면 기본 매수를 넘긴 만큼 계산해 월 청구서를 만듭니다.',
  primaryCta: '회사 만들고 시작하기',
  secondaryCta: '기능 살펴보기',
  staffNote: '직원이신가요? 대표에게 받은 초대 링크로 가입하세요.',
  loginLink: '이미 계정이 있다면 로그인',
};

// 히어로 오른쪽 화면 예시. 실제 데이터가 아니라는 표시를 함께 보여 준다
export const PREVIEW = {
  caption: '화면 예시',
  title: '12월 검침',
  period: '2026.12',
  summary: [
    { label: '검침 대상', value: '48대' },
    { label: '입력 완료', value: '31대' },
    { label: '초과 과금', value: '6건' },
  ],
  columns: ['거래처', '장비', '흑백', '컬러', '상태'],
  rows: [
    { partner: '한빛세무회계', device: 'C3530 · 2층', mono: '12,480', color: '3,102', status: 'ready' },
    { partner: '동해물산', device: 'M4250 · 사무실', mono: '28,915', color: '-', status: 'over' },
    { partner: '서윤치과', device: 'C2510 · 접수', mono: '6,230', color: '1,844', status: 'ready' },
    { partner: '새봄유치원', device: 'M2030 · 교무실', mono: '', color: '', status: 'waiting' },
  ],
} as const;

export const PREVIEW_STATUS = {
  ready: { label: '청구 준비', className: 'bg-emerald-50 text-emerald-700' },
  over: { label: '초과 과금', className: 'bg-amber-50 text-amber-800' },
  waiting: { label: '검침 대기', className: 'bg-slate-100 text-slate-600' },
} as const;

export const FEATURES = {
  title: '렌탈 업무 순서 그대로',
  description: '계약 한 건이 검침, 청구, 수납까지 이어집니다. 따로 장부를 맞춰 볼 필요가 없습니다.',
  items: [
    { title: '렌탈 계약', body: '기본료, 기본 매수, 초과 단가를 계약마다 정하고 계약 기간과 갱신일을 관리합니다.' },
    { title: '검침과 초과 과금', body: '흑백·컬러 카운터를 입력하면 기본 매수를 넘긴 만큼 초과 요금을 계산합니다.' },
    { title: '월 청구', body: '매달 계약과 검침을 모아 거래처별 청구서를 한 번에 만듭니다.' },
    { title: '수납과 미수', body: '입금을 기록하고 거래처별로 남은 금액을 확인합니다.' },
    { title: '장비 이력', body: '관리번호와 시리얼로 장비마다 설치 위치, 입고·출고, 수리 이력을 남깁니다.' },
    { title: '직원 초대와 권한', body: '대표가 직원을 초대하고 관리자·직원 역할로 볼 수 있는 범위를 나눕니다.' },
  ],
};

export const STEPS = {
  title: '시작하는 방법',
  items: [
    { title: '회사 만들기', body: '대표가 이메일이나 구글·카카오·네이버로 가입하고 사업자 정보를 입력합니다.' },
    { title: '직원 초대', body: '초대 링크를 보내면 직원이 링크로 가입해 같은 회사에 들어옵니다.' },
    { title: '장비와 계약 등록', body: '거래처, 장비, 계약을 등록하면 이번 달 검침부터 시작할 수 있습니다.' },
  ],
};

// 플랜·가격이 정해지면 여기만 고친다
export const PRICING = {
  title: '요금',
  description: '회사 단위 월 구독입니다. 직원 수와 장비 수에 따른 요금은 정식 출시 때 안내합니다.',
  cta: '회사 만들고 시작하기',
};

export const FAQ = {
  title: '자주 묻는 질문',
  items: [
    {
      question: '직원은 어떻게 가입하나요?',
      answer: '직원은 직접 가입하지 않습니다. 대표가 보낸 초대 링크로 가입하면 바로 같은 회사에 들어옵니다.',
    },
    {
      question: '쓰던 엑셀 자료를 옮길 수 있나요?',
      answer: '아직 엑셀 가져오기는 지원하지 않습니다. 지원하게 되면 이곳에 안내하겠습니다.',
    },
    {
      question: '검침은 자동으로 수집되나요?',
      answer: '지금은 카운터를 직접 입력합니다.',
    },
  ],
};

export const CLOSING = {
  title: '이번 달 검침부터 SaleRent로 해 보세요',
  cta: '회사 만들고 시작하기',
};
