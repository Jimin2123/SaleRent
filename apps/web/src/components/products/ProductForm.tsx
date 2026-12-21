import { isAxiosError } from 'axios';
import { useState, type FormEvent } from 'react';
import { flushSync } from 'react-dom';

import { apiErrorMessage } from '@/api/error';
import {
  PRODUCT_TYPE_LABEL,
  TRACKING_TYPE_LABEL,
  type Product,
  type ProductInput,
  type ProductType,
  type TrackingType,
} from '@/api/products';
import ChoiceOption from '@/components/form/ChoiceOption';
import FieldError from '@/components/form/FieldError';
import FormSection from '@/components/form/FormSection';
import TextField from '@/components/form/TextField';
import CategoryOptions from '@/components/products/CategoryOptions';
import Button from '@/components/ui/Button';
import ButtonLink from '@/components/ui/ButtonLink';
import Card from '@/components/ui/Card';
import useProductCategories from '@/hooks/useProductCategories';

interface ProductFormProps {
  // 주면 수정, 없으면 등록
  initial?: Product;
  submitLabel: string;
  cancelTo: string;
  onSubmit: (input: ProductInput) => Promise<void>;
}

// 품목 등록·수정 폼. 종류에 맞춰 관리 방식과 렌탈 가능 여부를 제한한다
// 서비스는 실물 없음, 렌탈은 한 대씩 관리하는 품목만 (API와 같은 규칙)
function ProductForm({ initial, submitLabel, cancelTo, onSubmit }: ProductFormProps) {
  const { categories } = useProductCategories();
  const [productType, setProductType] = useState<ProductType>(initial?.productType ?? 'EQUIPMENT');
  const [trackingType, setTrackingType] = useState<TrackingType>(initial?.trackingType ?? 'SERIAL');
  const [isRentable, setIsRentable] = useState(initial?.isRentable ?? true);
  // 분류 목록이 늦게 와도 고른 값이 바뀌지 않도록 값을 직접 쥔다
  const [categoryId, setCategoryId] = useState(initial?.categoryId ?? '');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const canRent = trackingType === 'SERIAL';

  const changeProductType = (next: ProductType) => {
    setProductType(next);
    const nextTracking = DEFAULT_TRACKING[next];
    setTrackingType(nextTracking);
    setIsRentable(nextTracking === 'SERIAL' && next === 'EQUIPMENT');
  };

  const changeTrackingType = (next: TrackingType) => {
    setTrackingType(next);
    if (next !== 'SERIAL') setIsRentable(false);
  };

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
    const formElement = e.currentTarget;
    const form = new FormData(formElement);
    const field = (name: string) => String(form.get(name) ?? '').trim();
    // 빈 선택 항목은 등록이면 보내지 않고, 수정이면 null로 비운다
    const empty = initial ? null : undefined;
    const isSellable = form.has('isSellable');
    const rentable = canRent && isRentable;

    const errors: Record<string, string> = {};
    if (!field('code')) errors.code = '코드를 입력하세요';
    if (!field('name')) errors.name = '품목명을 입력하세요';
    if (!categoryId) errors.categoryId = '분류를 고르세요';
    if (!field('unit')) errors.unit = '단위를 입력하세요';
    if (!rentable && !isSellable) errors.usage = '렌탈과 판매 중 하나 이상 고르세요';
    const price = field('defaultSalePrice').replace(/,/g, '');
    if (price && !/^\d+$/.test(price)) errors.defaultSalePrice = '0 이상 숫자로 입력하세요';
    if (!showErrors(formElement, errors)) return;

    setError('');
    setSubmitting(true);
    try {
      await onSubmit({
        code: field('code'),
        name: field('name'),
        categoryId,
        productType,
        trackingType,
        unit: field('unit'),
        isRentable: rentable,
        isSellable,
        spec: field('spec') || empty,
        defaultSalePrice: price ? Number(price) : empty,
        memo: field('memo') || empty,
      });
    } catch (err) {
      // 코드 중복은 코드 칸에 보여 준다
      if (isAxiosError(err) && err.response?.status === 409) {
        showErrors(formElement, { code: apiErrorMessage(err, '같은 코드의 품목이 이미 있습니다') });
      } else {
        setError(apiErrorMessage(err, initial ? EDIT_FALLBACK : '입력한 내용을 다시 확인하세요'));
      }
    } finally {
      setSubmitting(false);
    }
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

  return (
    // 고친 칸의 오류는 바로 지운다
    <form onSubmit={handleSubmit} onChange={(e) => clearError(errorKeyOf(e.target))} noValidate>
      <Card>
        <FormSection title="기본 정보" description="코드·품목명·분류·단위는 필수">
          <div className="grid grid-cols-2 gap-4">
            <TextField
              label="코드"
              required
              name="code"
              error={fieldErrors.code}
              defaultValue={initial?.code}
              maxLength={50}
              placeholder="MFP-C3530"
            />
            <TextField
              label="품목명"
              required
              name="name"
              error={fieldErrors.name}
              defaultValue={initial?.name}
              maxLength={100}
              placeholder="컬러 복합기"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <label className="block space-y-2">
              <span className="block text-sm leading-none font-medium text-slate-950">
                분류 <span className="text-red-500">*</span>
              </span>
              <select
                name="categoryId"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                aria-invalid={fieldErrors.categoryId ? true : undefined}
                className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-950 aria-invalid:border-red-500"
              >
                <option value="">분류 선택</option>
                {categories && <CategoryOptions categories={categories} keepId={initial?.categoryId} />}
              </select>
              {fieldErrors.categoryId && <FieldError>{fieldErrors.categoryId}</FieldError>}
              {categories?.length === 0 && (
                <p className="text-sm text-slate-500">분류가 없어요. 매니저가 분류 관리에서 먼저 만들어야 해요</p>
              )}
            </label>
            <TextField
              label="단위"
              required
              name="unit"
              error={fieldErrors.unit}
              defaultValue={initial?.unit ?? '대'}
              maxLength={20}
              placeholder="대, 개, 박스, 회"
            />
          </div>
          <TextField
            label="규격"
            name="spec"
            defaultValue={initial?.spec ?? ''}
            maxLength={255}
            placeholder="A3 / 컬러 / 35ppm"
          />
        </FormSection>

        <FormSection title="종류와 관리 방식" description="장비는 보통 한 대씩 관리번호로, 소모품은 수량으로 관리해요">
          <fieldset>
            <legend className="mb-2 block text-sm leading-none font-medium text-slate-950">
              종류 <span className="text-red-500">*</span>
            </legend>
            <div className="grid grid-cols-3 gap-2">
              {PRODUCT_TYPES.map((type) => (
                <ChoiceOption
                  key={type}
                  type="radio"
                  name="productType"
                  value={type}
                  label={PRODUCT_TYPE_LABEL[type]}
                  checked={productType === type}
                  onChange={() => changeProductType(type)}
                />
              ))}
            </div>
          </fieldset>
          {productType !== 'SERVICE' && (
            <fieldset>
              <legend className="mb-2 block text-sm leading-none font-medium text-slate-950">
                관리 방식 <span className="text-red-500">*</span>
              </legend>
              <div className="grid grid-cols-2 gap-2">
                {PHYSICAL_TRACKING.map((type) => (
                  <ChoiceOption
                    key={type}
                    type="radio"
                    name="trackingType"
                    value={type}
                    label={TRACKING_LABEL[type]}
                    checked={trackingType === type}
                    onChange={() => changeTrackingType(type)}
                  />
                ))}
              </div>
            </fieldset>
          )}
          <fieldset>
            <legend className="mb-2 block text-sm leading-none font-medium text-slate-950">
              용도 <span className="text-red-500">*</span>{' '}
              <span className="font-normal text-slate-500">(둘 다 선택 가능)</span>
            </legend>
            <div className="grid grid-cols-2 gap-2">
              <ChoiceOption
                type="checkbox"
                name="isRentable"
                label="렌탈"
                checked={canRent && isRentable}
                disabled={!canRent}
                onChange={(e) => setIsRentable(e.target.checked)}
                aria-invalid={fieldErrors.usage ? true : undefined}
              />
              <ChoiceOption
                type="checkbox"
                name="isSellable"
                label="판매"
                defaultChecked={initial?.isSellable ?? false}
                aria-invalid={fieldErrors.usage ? true : undefined}
              />
            </div>
            {!canRent && <p className="mt-2 text-sm text-slate-500">렌탈은 한 대씩 관리하는 품목만 할 수 있어요</p>}
            {fieldErrors.usage && (
              <div className="mt-2">
                <FieldError>{fieldErrors.usage}</FieldError>
              </div>
            )}
          </fieldset>
        </FormSection>

        <FormSection title="가격과 메모" description="판매 주문을 만들 때 기본값으로 들어가요">
          <TextField
            label="기본 판매가 (원)"
            name="defaultSalePrice"
            error={fieldErrors.defaultSalePrice}
            defaultValue={initial?.defaultSalePrice ?? ''}
            inputMode="numeric"
            placeholder="1500000"
          />
          <label className="block space-y-2">
            <span className="block text-sm leading-none font-medium text-slate-950">메모</span>
            <textarea
              name="memo"
              defaultValue={initial?.memo ?? ''}
              rows={3}
              className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-950 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:outline-none"
            />
          </label>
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

const PRODUCT_TYPES: ProductType[] = ['EQUIPMENT', 'CONSUMABLE', 'SERVICE'];

const PHYSICAL_TRACKING: TrackingType[] = ['SERIAL', 'QUANTITY'];

const TRACKING_LABEL: Record<TrackingType, string> = {
  ...TRACKING_TYPE_LABEL,
  SERIAL: '한 대씩 (관리번호)',
};

// 종류를 고르면 먼저 맞춰 주는 관리 방식
const DEFAULT_TRACKING: Record<ProductType, TrackingType> = {
  EQUIPMENT: 'SERIAL',
  CONSUMABLE: 'QUANTITY',
  SERVICE: 'NONE',
};

// 수정 실패는 대부분 자산·재고가 생긴 품목의 종류·관리 방식을 바꾸려 할 때다
const EDIT_FALLBACK = '저장하지 못했어요. 자산이나 재고 이력이 있는 품목은 종류·관리 방식을 바꿀 수 없어요';

// 바뀐 입력 칸이 어느 오류에 해당하는지
function errorKeyOf(target: EventTarget) {
  const name = (target as HTMLInputElement).name;
  return name === 'isRentable' || name === 'isSellable' ? 'usage' : name;
}

export default ProductForm;
