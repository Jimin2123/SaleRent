import { isAxiosError } from 'axios';
import { useState, type FormEvent } from 'react';
import { flushSync } from 'react-dom';

import { dateOnly, type Asset, type AssetInput } from '@/api/assets';
import { apiErrorMessage } from '@/api/error';
import type { Partner } from '@/api/partners';
import { productLabel, type Product } from '@/api/products';
import AmountField from '@/components/form/AmountField';
import ChoiceOption from '@/components/form/ChoiceOption';
import FieldError from '@/components/form/FieldError';
import FormSection from '@/components/form/FormSection';
import TextField from '@/components/form/TextField';
import Button from '@/components/ui/Button';
import ButtonLink from '@/components/ui/ButtonLink';
import Card from '@/components/ui/Card';
import useOptions from '@/hooks/useOptions';

interface AssetFormProps {
  // 주면 수정(품목·상태는 못 바꿈), 없으면 등록
  initial?: Asset;
  // 품목 목록에서 넘어오면 그 품목을 먼저 골라 둔다
  defaultProductId?: string;
  submitLabel: string;
  cancelTo: string;
  onSubmit: (input: AssetInput) => Promise<void>;
}

// 자산 등록·수정 폼. 이미 가진 장비도 등록할 수 있게 품목 말고는 모두 선택이다
function AssetForm({ initial, defaultProductId = '', submitLabel, cancelTo, onSubmit }: AssetFormProps) {
  // 한 대씩 관리하는 판매중 품목만 자산으로 등록한다
  const products = useOptions<Product>('/products', { trackingType: 'SERIAL', status: 'ACTIVE' });
  const suppliers = useOptions<Partner>('/partners', { role: 'SUPPLIER' });
  // 목록이 늦게 와도 고른 값이 바뀌지 않도록 값을 직접 쥔다
  const [productId, setProductId] = useState(initial?.productId ?? defaultProductId);
  const [partnerId, setPartnerId] = useState(initial?.purchasedFromPartnerId ?? '');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  // 지금 매입처가 매입거래처 목록에 없어도(거래처 종류를 바꾼 경우) 선택지에 남겨 둔다
  const currentPartner = initial?.purchasedFromPartner;
  const showCurrentPartner = currentPartner && !suppliers.some((p) => p.id === currentPartner.id);

  const clearError = (key: string) => {
    if (!fieldErrors[key]) return;
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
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
    const formElement = e.currentTarget;
    const form = new FormData(formElement);
    const field = (name: string) => String(form.get(name) ?? '').trim();
    // 빈 선택 항목은 등록이면 보내지 않고, 수정이면 null로 비운다
    const empty = initial ? null : undefined;
    const price = field('purchasePrice').replace(/,/g, '');

    const errors: Record<string, string> = {};
    if (!initial && !productId) errors.productId = '품목을 고르세요';
    if (initial && !field('assetNo')) errors.assetNo = '관리번호를 입력하세요';
    if (price && !/^\d+$/.test(price)) errors.purchasePrice = '0 이상 숫자로 입력하세요';
    if (!showErrors(formElement, errors)) return;

    setError('');
    setSubmitting(true);
    try {
      await onSubmit({
        ...(!initial && { productId, status: form.get('status') }),
        assetNo: field('assetNo') || undefined,
        serialNo: field('serialNo') || empty,
        purchasedAt: field('purchasedAt') || empty,
        purchasePrice: price ? Number(price) : empty,
        purchasedFromPartnerId: partnerId || empty,
        memo: field('memo') || empty,
      });
    } catch (err) {
      // 관리번호·시리얼 중복은 그 칸에 보여 준다
      const message = isAxiosError(err) && err.response?.status === 409 ? apiErrorMessage(err, '') : '';
      if (message) {
        showErrors(formElement, { [message.includes('시리얼') ? 'serialNo' : 'assetNo']: message });
      } else {
        setError(apiErrorMessage(err, '입력한 내용을 다시 확인하세요'));
      }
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
        <FormSection title="장비" description={initial ? '품목은 바꿀 수 없어요' : '품목은 필수, 나머지는 선택'}>
          {initial ? (
            <TextField label="품목" value={productLabel(initial.product)} readOnly />
          ) : (
            <label className="block space-y-2">
              <span className="block text-sm leading-none font-medium text-slate-950">
                품목 <span className="text-red-500">*</span>
              </span>
              <select
                name="productId"
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
                aria-invalid={fieldErrors.productId ? true : undefined}
                className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-950 aria-invalid:border-red-500"
              >
                <option value="">품목 선택</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {productLabel(p)}
                  </option>
                ))}
              </select>
              {fieldErrors.productId && <FieldError>{fieldErrors.productId}</FieldError>}
            </label>
          )}
          <div className="grid grid-cols-2 gap-4">
            <TextField
              label="관리번호"
              required={Boolean(initial)}
              name="assetNo"
              error={fieldErrors.assetNo}
              defaultValue={initial?.assetNo}
              maxLength={50}
              placeholder={initial ? 'AS-00001' : '비우면 자동 (AS-00001)'}
            />
            <TextField
              label="시리얼"
              name="serialNo"
              error={fieldErrors.serialNo}
              defaultValue={initial?.serialNo ?? ''}
              maxLength={100}
              placeholder="모르면 비워 두세요"
            />
          </div>
          {!initial && (
            <fieldset>
              <legend className="mb-2 block text-sm leading-none font-medium text-slate-950">처음 상태</legend>
              <div className="grid grid-cols-2 gap-2">
                <ChoiceOption type="radio" name="status" value="AVAILABLE" label="대기" defaultChecked />
                <ChoiceOption type="radio" name="status" value="INSPECTING" label="점검중" />
              </div>
            </fieldset>
          )}
        </FormSection>

        <FormSection title="매입 정보" description="모르면 비워 두고 나중에 채워도 돼요">
          <div className="grid grid-cols-2 gap-4">
            <TextField
              label="매입일"
              type="date"
              name="purchasedAt"
              defaultValue={dateOnly(initial?.purchasedAt ?? null) ?? ''}
            />
            <AmountField
              label="매입가 (원, 부가세 별도)"
              name="purchasePrice"
              error={fieldErrors.purchasePrice}
              defaultValue={initial?.purchasePrice ?? ''}
              placeholder="2,500,000"
            />
          </div>
          <label className="block space-y-2">
            <span className="block text-sm leading-none font-medium text-slate-950">매입처</span>
            <select
              name="purchasedFromPartnerId"
              value={partnerId}
              onChange={(e) => setPartnerId(e.target.value)}
              className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-950"
            >
              <option value="">선택 안 함</option>
              {showCurrentPartner && <option value={currentPartner.id}>{currentPartner.name}</option>}
              {suppliers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
        </FormSection>

        <FormSection title="메모" description="장비에 대해 남겨 둘 내용">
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

export default AssetForm;
