import { useCallback, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router';

import TextField from '@/components/form/TextField';
import Button from '@/components/ui/Button';
import usePostcode, { type PostcodeResult } from '@/hooks/usePostcode';

function RegisterPage() {
  const [postcode, setPostcode] = useState<PostcodeResult>({ zonecode: '', address: '' });
  const addressDetailRef = useRef<HTMLInputElement>(null);

  const openPostcode = usePostcode(
    useCallback((result: PostcodeResult) => {
      setPostcode(result);
      addressDetailRef.current?.focus();
    }, []),
  );

  // 회원가입 API 연동 전이라 제출은 막아 둔다
  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
  };

  return (
    <div className="w-full max-w-3xl rounded-lg border border-slate-200 bg-white p-8 shadow-sm">
      <h2 className="mb-8 text-lg font-semibold text-slate-950">회원가입</h2>

      <form onSubmit={handleSubmit} noValidate>
        <FormSection title="계정 정보" description="로그인에 사용할 이메일과 비밀번호">
          <TextField label="이메일" required type="email" name="email" placeholder="admin@example.com" />
          <TextField label="비밀번호" required type="password" name="password" placeholder="8자 이상 입력" />
          <TextField
            label="비밀번호 확인"
            required
            type="password"
            name="passwordConfirm"
            placeholder="비밀번호 재입력"
          />
          <TextField label="이름" required name="memberName" placeholder="홍길동" />
        </FormSection>

        <FormSection title="사업자 정보" description="사업자등록증에 적힌 내용">
          <div className="grid grid-cols-2 gap-4">
            <TextField label="상호명" required name="name" placeholder="(주)렌탈회사" />
            <div className="space-y-2">
              <span className="block text-sm leading-none font-medium text-slate-950">
                사업자등록번호 <span className="text-red-500">*</span>
              </span>
              <div className="flex gap-2">
                <TextField
                  name="businessRegistrationNo"
                  placeholder="123-45-67890"
                  maxLength={12}
                  aria-label="사업자등록번호"
                />
                <Button variant="outline">조회</Button>
              </div>
            </div>
          </div>
          <TextField label="대표자명" required name="representativeName" placeholder="홍길동" />
          <div className="grid grid-cols-2 gap-4">
            <TextField label="업태" name="businessType" placeholder="서비스업" />
            <TextField label="종목" name="businessItem" placeholder="렌탈업" />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <TextField label="대표전화" name="orgPhone" placeholder="02-1234-5678" />
            <TextField label="대표이메일" type="email" name="orgEmail" placeholder="contact@company.com" />
          </div>
        </FormSection>

        <FormSection title="사업장 주소" description="세금계산서에 표시되는 주소">
          <div className="space-y-2">
            <span className="block text-sm leading-none font-medium text-slate-950">
              주소 <span className="text-red-500">*</span>
            </span>
            <div className="flex gap-2">
              <div className="w-28">
                <TextField
                  name="zonecode"
                  value={postcode.zonecode}
                  placeholder="우편번호"
                  readOnly
                  aria-label="우편번호"
                />
              </div>
              <Button variant="outline" onClick={openPostcode}>
                주소 검색
              </Button>
            </div>
            <TextField name="address" value={postcode.address} placeholder="기본주소" readOnly aria-label="기본주소" />
            <TextField
              ref={addressDetailRef}
              name="addressDetail"
              placeholder="상세주소 (선택)"
              aria-label="상세주소"
            />
          </div>
        </FormSection>

        <Button type="submit" className="mt-8 w-full">
          가입하기
        </Button>
      </form>

      <p className="mt-4 text-center text-sm text-slate-500">
        이미 계정이 있으신가요?{' '}
        <Link to="/" className="text-indigo-500 underline-offset-4 hover:underline">
          로그인
        </Link>
      </p>
    </div>
  );
}

interface FormSectionProps {
  title: string;
  description: string;
  children: ReactNode;
}

// 왼쪽에 섹션 제목·설명, 오른쪽에 입력 칸을 두는 한 줄
function FormSection({ title, description, children }: FormSectionProps) {
  return (
    <section className="grid gap-6 border-b border-slate-200 py-8 first:pt-0 md:grid-cols-[220px_1fr]">
      <div>
        <h3 className="text-sm font-semibold text-slate-950">{title}</h3>
        <p className="mt-1 text-sm text-slate-500">{description}</p>
      </div>
      <div className="space-y-4">{children}</div>
    </section>
  );
}

export default RegisterPage;
