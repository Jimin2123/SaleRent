import { isAxiosError } from 'axios';
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';

import { api } from '@/api/client';
import { apiErrorMessage } from '@/api/error';
import { socialProviderLabel } from '@/api/social';
import TextField from '@/components/form/TextField';
import Button from '@/components/ui/Button';
import usePostcode, { type PostcodeResult } from '@/hooks/usePostcode';
import { useAuthStore } from '@/stores/authStore';

// POST /auth/social/signup/prefill 응답. 이메일은 제공자가 확인한 것만 온다
interface SocialPrefill {
  provider: string;
  name: string | null;
  email: string | null;
}

// 소셜 가입이면 주소에 가입 티켓(ticket)이 있다. 이메일·비밀번호 대신 소셜 계정으로 가입한다
function RegisterPage() {
  const ticket = useSearchParams()[0].get('ticket');
  const [prefill, setPrefill] = useState<SocialPrefill | null>(null);
  // 사업자등록번호는 숫자만 보관하고 화면에는 123-45-67890 형태로 보여 준다
  const [businessRegistrationNo, setBusinessRegistrationNo] = useState('');
  // 도로명·지번 주소와 건물명은 화면에 안 보이지만 가입 요청에 함께 보낸다
  const [postcode, setPostcode] = useState<PostcodeResult>({
    zonecode: '',
    address: '',
    roadAddress: '',
    jibunAddress: '',
    buildingName: '',
  });
  const addressDetailRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const signIn = useAuthStore((s) => s.signIn);
  const navigate = useNavigate();

  useEffect(() => {
    if (!ticket) return;
    api
      .post<SocialPrefill>('/auth/social/signup/prefill', { ticket })
      .then(({ data }) => setPrefill(data))
      .catch((err: unknown) => setError(signupErrorMessage(err)));
  }, [ticket]);

  const openPostcode = usePostcode(
    useCallback((result: PostcodeResult) => {
      setPostcode(result);
      addressDetailRef.current?.focus();
    }, []),
  );

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const field = (name: string) => String(form.get(name) ?? '').trim();
    // 빈 선택 항목은 보내지 않는다 (API가 빈 문자열을 값으로 받지 않게)
    const optional = (name: string) => field(name) || undefined;

    const invalid = validate(form, businessRegistrationNo, postcode, Boolean(ticket));
    if (invalid) {
      setError(invalid);
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      const account = ticket
        ? { url: '/auth/social/signup', body: { ticket } }
        : { url: '/auth/signup', body: { email: field('email'), password: String(form.get('password')) } };
      const { data } = await api.post<{ accessToken: string }>(account.url, {
        ...account.body,
        name: field('memberName'),
        company: {
          name: field('name'),
          companyType: field('companyType'),
          businessRegistrationNo,
          representativeName: field('representativeName'),
          phone: optional('orgPhone'),
          businessType: optional('businessType'),
          businessItem: optional('businessItem'),
          zonecode: postcode.zonecode,
          address: postcode.address,
          addressDetail: optional('addressDetail'),
          roadAddress: postcode.roadAddress || undefined,
          jibunAddress: postcode.jibunAddress || undefined,
          buildingName: postcode.buildingName || undefined,
        },
      });
      await signIn(data.accessToken);
      navigate('/', { replace: true });
    } catch (err) {
      setError(signupErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="w-full max-w-3xl rounded-lg border border-slate-200 bg-white p-8 shadow-sm">
      <h2 className="mb-8 text-lg font-semibold text-slate-950">회원가입</h2>

      {/* 소셜 가입은 미리 채울 정보를 받은 뒤에 입력 칸을 그린다 (이름 칸의 기본값). 티켓이 잘못됐으면 오류만 보인다 */}
      {ticket && !prefill ? (
        error ? (
          <p role="alert" className="text-sm text-red-500">
            {error}
          </p>
        ) : (
          <p className="text-sm text-slate-500">가입 정보를 불러오는 중입니다…</p>
        )
      ) : (
        <form onSubmit={handleSubmit} noValidate>
          {prefill ? (
            <FormSection title="계정 정보" description={`${socialProviderLabel(prefill.provider)} 계정으로 가입`}>
              {prefill.email && <TextField label="이메일" name="email" value={prefill.email} readOnly />}
              <TextField
                label="이름"
                required
                name="memberName"
                maxLength={50}
                defaultValue={prefill.name ?? ''}
                placeholder="홍길동"
              />
            </FormSection>
          ) : (
            <FormSection title="계정 정보" description="로그인에 사용할 이메일과 비밀번호">
              <TextField
                label="이메일"
                required
                type="email"
                name="email"
                maxLength={255}
                placeholder="admin@example.com"
              />
              <TextField
                label="비밀번호"
                required
                type="password"
                name="password"
                maxLength={72}
                placeholder="8자 이상 입력"
              />
              <TextField
                label="비밀번호 확인"
                required
                type="password"
                name="passwordConfirm"
                maxLength={72}
                placeholder="비밀번호 재입력"
              />
              <TextField label="이름" required name="memberName" maxLength={50} placeholder="홍길동" />
            </FormSection>
          )}

          <FormSection title="사업자 정보" description="사업자등록증에 적힌 내용">
            <fieldset className="space-y-2">
              <legend className="mb-2 block text-sm leading-none font-medium text-slate-950">
                사업자 구분 <span className="text-red-500">*</span>
              </legend>
              <div className="grid grid-cols-2 gap-2">
                <CompanyTypeOption value="INDIVIDUAL" label="개인사업자" />
                <CompanyTypeOption value="CORPORATION" label="법인사업자" />
              </div>
            </fieldset>
            <div className="grid grid-cols-2 gap-4">
              <TextField label="상호명" required name="name" maxLength={100} placeholder="(주)렌탈회사" />
              <div className="space-y-2">
                <span className="block text-sm leading-none font-medium text-slate-950">
                  사업자등록번호 <span className="text-red-500">*</span>
                </span>
                <div className="flex gap-2">
                  <TextField
                    name="businessRegistrationNo"
                    value={formatBusinessRegistrationNo(businessRegistrationNo)}
                    onChange={(e) => setBusinessRegistrationNo(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    inputMode="numeric"
                    placeholder="123-45-67890"
                    maxLength={12}
                    aria-label="사업자등록번호"
                  />
                  <Button variant="outline">조회</Button>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <TextField label="대표자명" required name="representativeName" maxLength={50} placeholder="홍길동" />
              <TextField label="대표전화" name="orgPhone" maxLength={20} placeholder="02-1234-5678" />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <TextField label="업태" name="businessType" maxLength={20} placeholder="서비스업" />
              <TextField label="종목" name="businessItem" maxLength={20} placeholder="렌탈업" />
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
              <TextField
                name="address"
                value={postcode.address}
                placeholder="기본주소"
                readOnly
                aria-label="기본주소"
              />
              <TextField
                ref={addressDetailRef}
                name="addressDetail"
                maxLength={255}
                placeholder="상세주소 (선택)"
                aria-label="상세주소"
              />
            </div>
          </FormSection>

          {error && (
            <p role="alert" className="mt-8 text-sm text-red-500">
              {error}
            </p>
          )}
          <Button type="submit" disabled={submitting} className="mt-8 w-full">
            가입하기
          </Button>
        </form>
      )}

      {/* state.from이 있으면 첫 화면에서 로그인 모달이 열린다 */}
      <p className="mt-4 text-center text-sm text-slate-500">
        이미 계정이 있으신가요?{' '}
        <Link to="/" state={{ from: '/' }} className="text-indigo-500 underline-offset-4 hover:underline">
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

interface CompanyTypeOptionProps {
  value: 'INDIVIDUAL' | 'CORPORATION';
  label: string;
}

// 사업자 구분 라디오를 버튼처럼 보이게 한 선택지
function CompanyTypeOption({ value, label }: CompanyTypeOptionProps) {
  return (
    <label className="flex h-10 cursor-pointer items-center justify-center rounded-md border border-slate-200 bg-white text-sm font-medium text-slate-950 hover:bg-slate-100 has-checked:border-indigo-500 has-checked:bg-indigo-50 has-checked:text-indigo-600 has-focus-visible:ring-2 has-focus-visible:ring-indigo-500 has-focus-visible:ring-offset-2">
      <input type="radio" name="companyType" value={value} required className="sr-only" />
      {label}
    </label>
  );
}

// 서버에 보내기 전에 빠진 값과 형식을 확인한다. 문제가 있으면 첫 번째 오류 문구를 돌려준다
// 소셜 가입은 이메일·비밀번호를 받지 않는다
function validate(form: FormData, businessRegistrationNo: string, postcode: PostcodeResult, social: boolean) {
  const field = (name: string) => String(form.get(name) ?? '').trim();
  const password = String(form.get('password'));
  if (!social) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(field('email'))) return '이메일 형식이 올바르지 않습니다';
    if (password.length < 8) return '비밀번호는 8자 이상이어야 합니다';
    if (password !== form.get('passwordConfirm')) return '비밀번호가 일치하지 않습니다';
  }
  if (!field('memberName')) return '이름을 입력하세요';
  if (!field('companyType')) return '사업자 구분을 선택하세요';
  if (!field('name')) return '상호명을 입력하세요';
  if (businessRegistrationNo.length !== 10) return '사업자등록번호 10자리를 입력하세요';
  if (!field('representativeName')) return '대표자명을 입력하세요';
  if (!postcode.zonecode) return '주소 검색으로 사업장 주소를 입력하세요';
  return null;
}

// 소셜 가입 티켓이 만료(30분)되거나 이미 쓰였으면 401이 온다
function signupErrorMessage(err: unknown) {
  if (isAxiosError(err) && err.response?.status === 401) {
    return '가입 시간이 지났습니다. 소셜 로그인을 다시 해 주세요';
  }
  return apiErrorMessage(err, '입력한 내용을 다시 확인하세요');
}

// 숫자 10자리를 123-45-67890 형태로 나눈다 (입력 중이면 있는 만큼만)
function formatBusinessRegistrationNo(digits: string) {
  return [digits.slice(0, 3), digits.slice(3, 5), digits.slice(5, 10)].filter(Boolean).join('-');
}

export default RegisterPage;
