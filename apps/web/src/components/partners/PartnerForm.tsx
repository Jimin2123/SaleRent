import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { flushSync } from 'react-dom';

import { api } from '@/api/client';
import { apiErrorMessage } from '@/api/error';
import {
  contactNameKey,
  emptyContact,
  managerName,
  PARTNER_STATUS_LABEL,
  PAYMENT_METHOD_LABEL,
  type ContactDraft,
  type PartnerDetail,
  type PartnerDuplicate,
  type PartnerInput,
  type PartyType,
} from '@/api/partners';
import ChoiceOption from '@/components/form/ChoiceOption';
import FieldError from '@/components/form/FieldError';
import FormSection from '@/components/form/FormSection';
import PhoneField from '@/components/form/PhoneField';
import TextField from '@/components/form/TextField';
import ContactsEditor from '@/components/partners/ContactsEditor';
import Button from '@/components/ui/Button';
import ButtonLink from '@/components/ui/ButtonLink';
import Card from '@/components/ui/Card';
import useMembers from '@/hooks/useMembers';
import usePostcode, { type PostcodeResult } from '@/hooks/usePostcode';
import { formatBusinessRegistrationNo } from '@/utils/format';
import { savedPostcode } from '@/utils/postcode';

interface PartnerFormProps {
  // 주면 수정, 없으면 등록. 담당자는 등록할 때만 함께 받는다 (수정은 상세 화면의 담당자 탭에서)
  initial?: PartnerDetail;
  submitLabel: string;
  cancelTo: string;
  onSubmit: (input: PartnerInput) => Promise<void>;
}

// 거래처 등록·수정 폼. 필수는 이름·구분·거래처 종류(매입·매출 중 하나 이상)뿐이다
// 사업자 정보는 사업자일 때만 보인다
function PartnerForm({ initial, submitLabel, cancelTo, onSubmit }: PartnerFormProps) {
  const [partyType, setPartyType] = useState<PartyType>(initial?.partyType ?? 'BUSINESS');
  // 사업자등록번호는 숫자만 보관하고 화면에는 123-45-67890 형태로 보여 준다
  const [businessRegistrationNo, setBusinessRegistrationNo] = useState(initial?.businessRegistrationNo ?? '');
  // 어느 번호로 조회한 결과인지 함께 둬서, 번호를 고치면 바로 경고가 사라지게 한다
  const [duplicateCheck, setDuplicateCheck] = useState<{ no: string; items: PartnerDuplicate[] } | null>(null);
  // 도로명·지번 주소와 건물명은 화면에 안 보이지만 등록 요청에 함께 보낸다
  const [postcode, setPostcode] = useState<PostcodeResult | null>(initial ? savedPostcode(initial) : null);
  const addressDetailRef = useRef<HTMLInputElement>(null);
  // 담당자는 선택이다. 빈 칸 하나로 시작하고, 아무것도 안 쓴 칸은 보내지 않는다
  const [contacts, setContacts] = useState<ContactDraft[]>([emptyContact(1)]);
  const [primaryKey, setPrimaryKey] = useState<number | null>(1);
  // 칸별 오류는 그 칸 아래에, 서버 오류는 등록 버튼 위에 보여 준다
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  // 담당 직원은 재직 중인 사람만 고른다. 지금 담당은 목록에 없어도(정지·퇴사, 목록을 아직 못 받음) 선택지에 남겨 둔다
  // 목록이 늦게 와도 고른 값이 바뀌지 않도록 값을 직접 쥔다
  const [managerMemberId, setManagerMemberId] = useState(initial?.managerMemberId ?? '');
  const activeMembers = useMembers().filter((m) => m.status === 'ACTIVE');
  const currentManager = initial?.managerMember;
  const showCurrentManager = currentManager && !activeMembers.some((m) => m.id === currentManager.id);
  const isBusiness = partyType === 'BUSINESS';
  // 수정할 때는 자기 자신을 빼고 본다
  const duplicates =
    isBusiness && duplicateCheck?.no === businessRegistrationNo
      ? duplicateCheck.items.filter((d) => d.id !== initial?.id)
      : [];

  // 같은 사업자번호 거래처가 있으면 경고만 한다 (등록은 막지 않는다)
  useEffect(() => {
    if (!isBusiness || businessRegistrationNo.length !== 10) return;
    let ignore = false;
    api
      .get<PartnerDuplicate[]>('/partners/duplicates', { params: { businessRegistrationNo } })
      .then(({ data }) => {
        if (!ignore) setDuplicateCheck({ no: businessRegistrationNo, items: data });
      })
      .catch(() => {
        // 경고용 조회라 실패해도 등록을 계속할 수 있게 둔다
      });
    return () => {
      ignore = true;
    };
  }, [isBusiness, businessRegistrationNo]);

  const openPostcode = usePostcode(
    useCallback((result: PostcodeResult) => {
      setPostcode(result);
      addressDetailRef.current?.focus();
    }, []),
  );

  const clearError = (key: string) => {
    if (!fieldErrors[key]) return;
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const field = (name: string) => String(form.get(name) ?? '').trim();
    // 빈 선택 항목은 등록이면 보내지 않고, 수정이면 null로 비운다 (API가 빈 문자열을 값으로 받지 않게)
    const empty = initial ? null : undefined;
    const optional = (name: string) => field(name) || empty;
    const isCustomer = form.has('isCustomer');
    const isSupplier = form.has('isSupplier');

    const filledContacts = contacts.filter((c) =>
      [c.name, c.title, c.department, c.phone, c.email].some((v) => v.trim()),
    );
    const errors = validate(field('name'), isCustomer, isSupplier, isBusiness ? businessRegistrationNo : '');
    for (const c of filledContacts) {
      if (!c.name.trim()) errors[contactNameKey(c.key)] = '담당자 이름을 입력하세요';
    }
    // 오류를 바로 그린 뒤 첫 번째 잘못된 칸으로 옮겨 간다 (화면 아래쪽 칸도 놓치지 않게)
    flushSync(() => setFieldErrors(errors));
    if (Object.keys(errors).length > 0) {
      const first = e.currentTarget.querySelector<HTMLElement>('[aria-invalid="true"]');
      first?.scrollIntoView({ block: 'center' });
      first?.focus({ preventScroll: true });
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      await onSubmit({
        partyType,
        name: field('name'),
        isCustomer,
        isSupplier,
        ...(isBusiness && {
          businessRegistrationNo: businessRegistrationNo || empty,
          representativeName: optional('representativeName'),
          businessType: optional('businessType'),
          businessItem: optional('businessItem'),
        }),
        phone: optional('phone'),
        email: optional('email'),
        taxInvoiceEmail: optional('taxInvoiceEmail'),
        ...(postcode && {
          zonecode: postcode.zonecode,
          address: postcode.address,
          roadAddress: postcode.roadAddress || empty,
          jibunAddress: postcode.jibunAddress || empty,
          buildingName: postcode.buildingName || empty,
          addressDetail: optional('addressDetail'),
        }),
        defaultPaymentMethod: optional('defaultPaymentMethod'),
        defaultPaymentDay: field('defaultPaymentDay') ? Number(field('defaultPaymentDay')) : empty,
        memo: optional('memo'),
        // 바꾸지 않았으면 보내지 않는다 (지금 담당이 정지·퇴사했어도 그대로 둘 수 있게)
        managerMemberId:
          field('managerMemberId') === (initial?.managerMemberId ?? '') ? undefined : optional('managerMemberId'),
        ...(filledContacts.length > 0 && {
          contacts: filledContacts.map((c) => ({
            name: c.name.trim(),
            title: c.title.trim() || undefined,
            department: c.department.trim() || undefined,
            phone: c.phone.trim() || undefined,
            email: c.email.trim() || undefined,
            isPrimary: c.key === primaryKey,
          })),
        }),
      });
    } catch (err) {
      setError(apiErrorMessage(err, '입력한 내용을 다시 확인하세요'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    // 고친 칸의 오류는 바로 지운다
    <form onSubmit={handleSubmit} onChange={(e) => clearError(errorKeyOf(e.target))} noValidate>
      <Card>
        <FormSection title="기본 정보" description="구분과 거래처 종류, 이름은 필수">
          <fieldset>
            <legend className="mb-2 block text-sm leading-none font-medium text-slate-950">
              구분 <span className="text-red-500">*</span>
            </legend>
            <div className="grid grid-cols-2 gap-2">
              <ChoiceOption
                type="radio"
                name="partyType"
                value="BUSINESS"
                label="사업자"
                checked={isBusiness}
                onChange={() => setPartyType('BUSINESS')}
              />
              <ChoiceOption
                type="radio"
                name="partyType"
                value="INDIVIDUAL"
                label="개인"
                checked={!isBusiness}
                onChange={() => setPartyType('INDIVIDUAL')}
              />
            </div>
          </fieldset>
          <fieldset>
            <legend className="mb-2 block text-sm leading-none font-medium text-slate-950">
              거래처 종류 <span className="text-red-500">*</span>{' '}
              <span className="font-normal text-slate-500">(둘 다 선택 가능)</span>
            </legend>
            <div className="grid grid-cols-2 gap-2">
              <ChoiceOption
                type="checkbox"
                name="isCustomer"
                label="매출거래처"
                aria-invalid={fieldErrors.roles ? true : undefined}
                defaultChecked={initial?.isCustomer ?? true}
              />
              <ChoiceOption
                type="checkbox"
                name="isSupplier"
                label="매입거래처"
                aria-invalid={fieldErrors.roles ? true : undefined}
                defaultChecked={initial?.isSupplier ?? false}
              />
            </div>
            {fieldErrors.roles && (
              <div className="mt-2">
                <FieldError>{fieldErrors.roles}</FieldError>
              </div>
            )}
          </fieldset>
          <TextField
            label={isBusiness ? '상호명' : '이름'}
            required
            name="name"
            error={fieldErrors.name}
            defaultValue={initial?.name}
            maxLength={100}
            placeholder={isBusiness ? '(주)한빛상사' : '홍길동'}
          />
          <div className="grid grid-cols-2 gap-4">
            <PhoneField label="전화번호" name="phone" defaultValue={initial?.phone ?? ''} placeholder="02-1234-5678" />
            <TextField
              label="이메일"
              type="email"
              name="email"
              defaultValue={initial?.email ?? ''}
              maxLength={255}
              placeholder="contact@example.com"
            />
          </div>
        </FormSection>

        {isBusiness && (
          <FormSection title="사업자 정보" description="세금계산서 발행에 쓰여요">
            <div className="space-y-2">
              <TextField
                label="사업자등록번호"
                name="businessRegistrationNo"
                error={fieldErrors.businessRegistrationNo}
                value={formatBusinessRegistrationNo(businessRegistrationNo)}
                onChange={(e) => setBusinessRegistrationNo(e.target.value.replace(/\D/g, '').slice(0, 10))}
                inputMode="numeric"
                placeholder="123-45-67890"
                maxLength={12}
              />
              {duplicates.length > 0 && (
                <p role="status" className="text-sm text-amber-600">
                  같은 사업자번호로 등록된 거래처가 있어요:{' '}
                  {duplicates.map((d) => `${d.name}(${PARTNER_STATUS_LABEL[d.status]})`).join(', ')}
                </p>
              )}
            </div>
            <div className="grid grid-cols-2 gap-4">
              <TextField
                label="대표자명"
                name="representativeName"
                defaultValue={initial?.representativeName ?? ''}
                maxLength={50}
                placeholder="홍길동"
              />
              <TextField
                label="세금계산서 이메일"
                type="email"
                name="taxInvoiceEmail"
                defaultValue={initial?.taxInvoiceEmail ?? ''}
                maxLength={255}
                placeholder="tax@example.com"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <TextField
                label="업태"
                name="businessType"
                defaultValue={initial?.businessType ?? ''}
                maxLength={20}
                placeholder="도소매"
              />
              <TextField
                label="종목"
                name="businessItem"
                defaultValue={initial?.businessItem ?? ''}
                maxLength={20}
                placeholder="사무기기"
              />
            </div>
          </FormSection>
        )}

        {!initial && (
          <FormSection title="담당자" description="거래처 소속 직원 (선택)">
            <ContactsEditor
              contacts={contacts}
              primaryKey={primaryKey}
              nameErrors={fieldErrors}
              onChange={setContacts}
              onPrimaryChange={setPrimaryKey}
            />
          </FormSection>
        )}

        <FormSection title="주소" description={isBusiness ? '사업자등록증의 주소' : '거래처 주소'}>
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
              defaultValue={initial?.addressDetail ?? ''}
              maxLength={255}
              placeholder="상세주소"
              aria-label="상세주소"
              disabled={!postcode}
            />
          </div>
        </FormSection>

        <FormSection title="기본 거래 조건" description="렌탈 계약을 만들 때 기본값으로 들어가요">
          <div className="grid grid-cols-2 gap-4">
            <label className="block space-y-2">
              <span className="block text-sm leading-none font-medium text-slate-950">결제 수단</span>
              <select
                name="defaultPaymentMethod"
                defaultValue={initial?.defaultPaymentMethod ?? ''}
                className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-950"
              >
                <option value="">선택 안 함</option>
                {Object.entries(PAYMENT_METHOD_LABEL).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <TextField
              label="결제일 (매월)"
              type="number"
              name="defaultPaymentDay"
              defaultValue={initial?.defaultPaymentDay ?? ''}
              min={1}
              max={31}
              placeholder="25"
            />
          </div>
        </FormSection>

        <FormSection title="우리 쪽 담당 직원" description="이 거래처를 맡는 직원">
          <label className="block space-y-2">
            <span className="block text-sm leading-none font-medium text-slate-950">담당 직원</span>
            <select
              name="managerMemberId"
              value={managerMemberId}
              onChange={(e) => setManagerMemberId(e.target.value)}
              className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-950"
            >
              <option value="">지정 안 함</option>
              {showCurrentManager && <option value={currentManager.id}>{managerName(currentManager)}</option>}
              {activeMembers.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </label>
        </FormSection>

        <FormSection title="메모" description="거래처에 대해 남겨 둘 내용">
          <textarea
            name="memo"
            defaultValue={initial?.memo ?? ''}
            rows={3}
            aria-label="메모"
            className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-950 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:outline-none"
          />
        </FormSection>
      </Card>
      {error && (
        <p role="alert" className="mt-4 text-sm text-red-500">
          {error}
        </p>
      )}
      <div className="mt-4 flex justify-end gap-2">
        <ButtonLink to={cancelTo} variant="outline">
          취소
        </ButtonLink>
        <Button type="submit" disabled={submitting}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}

// 칸 이름별 오류 문구. 거래처 종류는 roles, 담당자 이름은 contactNameKey
type FieldErrors = Record<string, string>;

// 서버에 보내기 전에 빠진 값과 형식을 확인한다
function validate(name: string, isCustomer: boolean, isSupplier: boolean, businessRegistrationNo: string) {
  const errors: FieldErrors = {};
  if (!name) errors.name = '이름을 입력하세요';
  if (!isCustomer && !isSupplier) errors.roles = '매출거래처와 매입거래처 중 하나 이상 선택하세요';
  if (businessRegistrationNo && businessRegistrationNo.length !== 10) {
    errors.businessRegistrationNo = '사업자등록번호 10자리를 입력하세요';
  }
  return errors;
}

// 바뀐 입력 칸이 어느 오류에 해당하는지
function errorKeyOf(target: EventTarget) {
  const name = (target as HTMLInputElement).name;
  return name === 'isCustomer' || name === 'isSupplier' ? 'roles' : name;
}

export default PartnerForm;
