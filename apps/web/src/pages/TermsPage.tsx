import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';

import Button from '@/components/ui/Button';

function TermsPage() {
  const navigate = useNavigate();
  // 소셜 가입(/signup/social?ticket=...)이면 가입 티켓을 가입 정보 입력 화면에 넘긴다
  const { search } = useLocation();
  const [agreedTerms, setAgreedTerms] = useState(false);
  const [agreedPrivacy, setAgreedPrivacy] = useState(false);

  const allAgreed = agreedTerms && agreedPrivacy;

  const handleAgreeAll = (checked: boolean) => {
    setAgreedTerms(checked);
    setAgreedPrivacy(checked);
  };

  return (
    <div className="w-full max-w-sm rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
      <h2 className="mb-2 text-lg font-semibold text-slate-950">서비스 이용약관 동의</h2>
      <p className="mb-6 text-sm text-slate-500">서비스 이용을 위해 아래 약관에 동의해 주세요.</p>

      <label className="mb-4 flex cursor-pointer items-center gap-2 rounded-md border border-slate-200 bg-slate-100/40 p-3">
        <input
          type="checkbox"
          checked={allAgreed}
          onChange={(e) => handleAgreeAll(e.target.checked)}
          className="size-4 accent-indigo-500"
        />
        <span className="text-sm font-medium text-slate-950">전체 동의</span>
      </label>

      <div className="space-y-4">
        <TermsSection label="이용약관 동의" text={TERMS_OF_SERVICE} checked={agreedTerms} onChange={setAgreedTerms} />
        <TermsSection
          label="개인정보처리방침 동의"
          text={PRIVACY_POLICY}
          checked={agreedPrivacy}
          onChange={setAgreedPrivacy}
        />
      </div>

      <Button
        className="mt-6 w-full"
        disabled={!allAgreed}
        onClick={() => void navigate({ pathname: '/register', search })}
      >
        동의하고 가입하기
      </Button>

      <p className="mt-4 text-center text-sm text-slate-500">
        이미 계정이 있으신가요?{' '}
        <Link to="/" className="text-indigo-500 underline-offset-4 hover:underline">
          로그인
        </Link>
      </p>
    </div>
  );
}

interface TermsSectionProps {
  label: string;
  text: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

function TermsSection({ label, text, checked, onChange }: TermsSectionProps) {
  return (
    <div className="space-y-2">
      <label className="flex cursor-pointer items-center gap-2">
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="size-4 accent-indigo-500"
        />
        <span className="text-sm font-medium text-slate-950">
          {label} <span className="text-red-500">(필수)</span>
        </span>
      </label>
      <div className="h-32 overflow-y-auto rounded border border-slate-200 bg-slate-100/20 p-3 text-xs leading-relaxed whitespace-pre-wrap text-slate-500">
        {text}
      </div>
    </div>
  );
}

const TERMS_OF_SERVICE = `제1조 (목적)
이 약관은 SaleRent(이하 "서비스")의 이용 조건 및 절차, 이용자와 서비스 제공자의 권리·의무 등을 규정함을 목적으로 합니다.

제2조 (서비스 이용)
서비스는 렌탈 자산 관리, 계약 관리, 고객 관리 등의 기능을 제공합니다. 이용자는 본 약관에 동의함으로써 서비스를 이용할 수 있습니다.

제3조 (이용자의 의무)
이용자는 관계 법령, 본 약관의 규정, 서비스 이용안내 등을 준수하여야 하며, 서비스의 정상적인 운영을 방해하는 행위를 하여서는 안 됩니다.

제4조 (서비스 제공의 중단)
서비스 제공자는 시스템 정기점검, 설비의 교체 또는 고장, 통신 두절 등의 경우 서비스 제공을 일시적으로 중단할 수 있습니다.

제5조 (면책조항)
서비스 제공자는 천재지변 또는 이에 준하는 불가항력으로 인하여 서비스를 제공할 수 없는 경우에는 책임이 면제됩니다.`;

const PRIVACY_POLICY = `제1조 (수집하는 개인정보 항목)
회사는 서비스 제공을 위해 다음의 개인정보를 수집합니다.
- 필수 항목: 이메일, 비밀번호, 이름, 사업자등록번호, 상호명, 대표자명, 주소

제2조 (개인정보의 수집 및 이용 목적)
수집한 개인정보는 서비스 제공, 회원 관리, 계약 관리 등에 이용됩니다.

제3조 (개인정보의 보유 및 이용 기간)
이용자의 개인정보는 서비스 이용 계약이 존속하는 기간 동안 보유합니다. 회원 탈퇴 시 즉시 파기합니다.

제4조 (개인정보의 제3자 제공)
회사는 이용자의 동의 없이 개인정보를 제3자에게 제공하지 않습니다.

제5조 (개인정보 보호 책임자)
개인정보 보호에 관한 문의사항은 고객센터를 통해 문의하시기 바랍니다.`;

export default TermsPage;
