import { useState, type FormEvent } from 'react';
import { flushSync } from 'react-dom';

import { dateOnly } from '@/api/assets';
import { apiErrorMessage } from '@/api/error';
import type { InspectionSettings } from '@/api/inspections';
import { PAYMENT_METHOD_LABEL } from '@/api/partners';
import {
  ALLOWANCE_METHOD_LABEL,
  contractMonths,
  endDateAfter,
  ITEM_NUMBER_FIELDS,
  MONTH_DAY_ERROR,
  MONTH_DAY_PATTERN,
  MONTHS_PATTERN,
  parseAmount,
  toItemDraft,
  validateItems,
  type AllowanceMethod,
  type BillingSettings,
  type ContractPartner,
  type ItemDraft,
  type ProrationMethod,
  type RentalContractDetail,
  type RentalContractInput,
} from '@/api/rentalContracts';
import AmountField from '@/components/form/AmountField';
import ChoiceOption from '@/components/form/ChoiceOption';
import FormSection from '@/components/form/FormSection';
import SearchPicker from '@/components/form/SearchPicker';
import TextField from '@/components/form/TextField';
import InspectionCycleFields from '@/components/inspections/InspectionCycleFields';
import ContractItemsEditor from '@/components/rental-contracts/ContractItemsEditor';
import ProrationMethodField from '@/components/rental-contracts/ProrationMethodField';
import Button from '@/components/ui/Button';
import ButtonLink from '@/components/ui/ButtonLink';
import Card from '@/components/ui/Card';
import TextButton from '@/components/ui/TextButton';
import useFetch from '@/hooks/useFetch';
import usePartner from '@/hooks/usePartner';

interface RentalContractFormProps {
  // 폼의 처음 값. 수정할 계약이나 재계약할 내용. 없으면 빈 폼
  initial?: RentalContractDetail;
  submitLabel: string;
  cancelTo: string;
  onSubmit: (input: RentalContractInput) => Promise<void>;
}

// 렌탈 계약 등록·수정 폼. 저장하면 화면에 보이는 값 전체를 보낸다
function RentalContractForm({ initial, submitLabel, cancelTo, onSubmit }: RentalContractFormProps) {
  const [partner, setPartner] = useState<{ id: string; name: string } | null>(initial?.partner ?? null);
  const [startDate, setStartDate] = useState(dateOnly(initial?.startDate ?? null) ?? '');
  const [months, setMonths] = useState(
    String((initial && contractMonths(initial.startDate.slice(0, 10), initial.endDate.slice(0, 10))) ?? ''),
  );
  // 만기일은 직접 받지 않고 시작일과 개월 수로 계산한다. 아직 계산할 수 없으면 빈 값
  const endDate = startDate && MONTHS_PATTERN.test(months) ? endDateAfter(startDate, Number(months)) : '';
  const [paymentMethod, setPaymentMethod] = useState<string>(initial?.paymentMethod ?? '');
  const [paymentDay, setPaymentDay] = useState(String(initial?.paymentDay ?? ''));
  const [method, setMethod] = useState<AllowanceMethod>(initial?.allowanceMethod ?? 'PER_ASSET');
  // 새 계약은 회사 기본값이 처음 값이다. 못 불러왔으면 보내지 않고 api가 채우게 한다
  const [pickedProration, setPickedProration] = useState<ProrationMethod | undefined>(initial?.prorationMethod);
  const { data: settings } = useFetch<BillingSettings>('/company/billing-settings', {}, '');
  const prorationMethod = pickedProration ?? settings?.prorationMethod;
  const [pickedInspection, setPickedInspection] = useState(initial && String(initial.inspectionMonths ?? ''));
  const { data: inspection } = useFetch<InspectionSettings>('/company/inspection-settings', {}, '');
  const inspectionMonths = pickedInspection ?? (inspection ? String(inspection.inspectionMonths ?? '') : undefined);
  const [inspectionDay, setInspectionDay] = useState(String(initial?.inspectionDay ?? ''));
  const [items, setItems] = useState<ItemDraft[]>(initial?.items.map(toItemDraft) ?? []);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  // 설치 장소를 고르려고 거래처 상세를 부른다. 거래처를 막 바꿨으면 앞 거래처 것은 쓰지 않는다
  const { partner: detail, error: partnerError } = usePartner(partner?.id);
  const sites = detail && detail.id === partner?.id ? detail.sites : [];

  const clearError = (key: string) => {
    if (!fieldErrors[key]) return;
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  // 결제 조건은 거래처 기본값으로 채우고, 앞 거래처의 설치 장소는 비운다
  const pickPartner = (picked: ContractPartner) => {
    setPartner({ id: picked.id, name: picked.name });
    setPaymentMethod(picked.defaultPaymentMethod ?? '');
    setPaymentDay(String(picked.defaultPaymentDay ?? ''));
    setItems((prev) => prev.map((item) => ({ ...item, siteId: '' })));
    clearError('partnerId');
  };

  // 오류를 바로 그린 뒤 첫 번째 잘못된 칸으로 옮겨 간다. 오류가 없으면 true
  const showErrors = (formElement: HTMLFormElement, errors: Record<string, string>) => {
    flushSync(() => setFieldErrors(errors));
    if (Object.keys(errors).length === 0) return true;
    const first = formElement.querySelector<HTMLElement>('[aria-invalid="true"]');
    first?.scrollIntoView({ block: 'center' });
    first?.focus({ preventScroll: true });
    return false;
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const field = (name: string) => String(form.get(name) ?? '').trim();
    const deposit = parseAmount(field('deposit'));

    const errors = validateItems(items, method);
    if (!partner) errors.partnerId = '거래처를 고르세요';
    if (!startDate) errors.startDate = '시작일을 입력하세요';
    if (!MONTHS_PATTERN.test(months)) errors.months = '1~999 사이 개월 수로 입력하세요';
    if (paymentDay && !MONTH_DAY_PATTERN.test(paymentDay)) errors.paymentDay = MONTH_DAY_ERROR;
    if (Number.isNaN(deposit)) errors.deposit = '0 이상 정수로 입력하세요 (9자리까지)';
    if (inspectionMonths && inspectionDay && !MONTH_DAY_PATTERN.test(inspectionDay)) {
      errors.inspectionDay = MONTH_DAY_ERROR;
    }
    if (items.length === 0) errors.items = '장비를 하나 이상 담으세요';
    if (!showErrors(e.currentTarget, errors)) return;

    setError('');
    setSubmitting(true);
    try {
      await onSubmit({
        partnerId: partner?.id,
        startDate,
        endDate,
        paymentMethod: paymentMethod || null,
        paymentDay: paymentDay ? Number(paymentDay) : null,
        allowanceMethod: method,
        prorationMethod,
        inspectionMonths: inspectionMonths === undefined ? undefined : Number(inspectionMonths) || null,
        inspectionDay: inspectionMonths && inspectionDay ? Number(inspectionDay) : null,
        deposit: deposit ?? 0,
        memo: field('memo') || null,
        items: items.map((item) => ({
          assetId: item.asset.id,
          siteId: item.siteId || null,
          ...Object.fromEntries(ITEM_NUMBER_FIELDS.map((name) => [name, parseAmount(item[name])])),
        })),
      });
    } catch (err) {
      setError(apiErrorMessage(err, '입력한 내용을 다시 확인하세요'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    // 고친 칸의 오류는 바로 지운다
    <form
      onSubmit={handleSubmit}
      onChange={(e) => clearError((e.target as Partial<HTMLInputElement>).name ?? '')}
      noValidate
    >
      <Card>
        <FormSection title="거래처" description="거래중인 매출거래처만 고를 수 있어요">
          {partner ? (
            <div className="space-y-2">
              <span className="block text-sm leading-none font-medium text-slate-950">
                거래처 <span className="text-red-500">*</span>
              </span>
              <div className="flex h-10 items-center justify-between rounded-md border border-slate-200 bg-slate-50 px-3 text-sm">
                <span className="text-slate-950">{partner.name}</span>
                {/* 재계약은 거래처를 바꿀 수 없다 */}
                {!initial?.renewedFrom && (
                  <TextButton onClick={() => setPartner(null)} aria-label="거래처 바꾸기">
                    바꾸기
                  </TextButton>
                )}
              </div>
              {partnerError && (
                <p role="alert" className="text-sm text-red-500">
                  {partnerError}
                </p>
              )}
            </div>
          ) : (
            <SearchPicker<ContractPartner>
              label="거래처"
              required
              placeholder="이름 · 사업자번호 · 전화를 넣고 엔터 (비우고 엔터면 전체)"
              path="/partners"
              params={{ role: 'CUSTOMER', status: 'ACTIVE' }}
              itemLabel={(p) => p.name}
              onPick={pickPartner}
              error={fieldErrors.partnerId}
            />
          )}
        </FormSection>

        <FormSection title="계약 조건" description="결제 조건은 거래처의 기본값으로 채워져요">
          <div className="grid grid-cols-2 gap-4">
            <TextField
              label="시작일"
              required
              type="date"
              name="startDate"
              error={fieldErrors.startDate}
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
            <div className="space-y-2">
              <TextField
                label="계약 기간 (개월)"
                required
                name="months"
                error={fieldErrors.months}
                value={months}
                onChange={(e) => setMonths(e.target.value.trim())}
                inputMode="numeric"
                placeholder="36"
              />
              {endDate && (
                <p role="status" className="text-sm text-slate-500">
                  만기일 {endDate}
                </p>
              )}
            </div>
            <label className="block space-y-2">
              <span className="block text-sm leading-none font-medium text-slate-950">결제 수단</span>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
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
              name="paymentDay"
              error={fieldErrors.paymentDay}
              value={paymentDay}
              onChange={(e) => setPaymentDay(e.target.value)}
              inputMode="numeric"
              placeholder="25"
            />
            <AmountField
              label="보증금 (원)"
              name="deposit"
              error={fieldErrors.deposit}
              defaultValue={initial?.deposit || ''}
              placeholder="없으면 비워 두세요"
            />
            <InspectionCycleFields
              months={inspectionMonths ?? ''}
              day={inspectionDay}
              onChangeMonths={setPickedInspection}
              onChangeDay={setInspectionDay}
              dayError={fieldErrors.inspectionDay}
            />
          </div>
        </FormSection>

        <FormSection
          title="장비와 요금"
          description="금액은 부가세 별도예요. 카운터가 없는 장비는 기본 임대료만 넣으세요"
        >
          <fieldset>
            <legend className="mb-2 block text-sm leading-none font-medium text-slate-950">기본 매수 계산</legend>
            <div className="grid grid-cols-2 gap-2">
              {Object.entries(ALLOWANCE_METHOD_LABEL).map(([value, label]) => (
                <ChoiceOption
                  key={value}
                  type="radio"
                  name="allowanceMethod"
                  value={value}
                  label={label}
                  checked={method === value}
                  onChange={() => setMethod(value as AllowanceMethod)}
                />
              ))}
            </div>
            <p className="mt-2 text-sm text-slate-500">
              {method === 'POOLED'
                ? '모든 장비의 기본 매수를 더해서, 다 함께 쓴 매수와 비교해요. 초과 단가는 모두 같아야 해요'
                : '장비마다 자기 기본 매수를 넘긴 만큼만 초과로 계산해요'}
            </p>
          </fieldset>
          <ProrationMethodField value={prorationMethod} onChange={setPickedProration} />
          <ContractItemsEditor
            items={items}
            sites={sites}
            onChange={(next) => {
              setItems(next);
              clearError('items');
            }}
            errors={fieldErrors}
          />
        </FormSection>

        <FormSection title="메모" description="계약에 대해 남겨 둘 내용">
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

export default RentalContractForm;
