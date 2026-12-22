import { useState, type FormEvent } from 'react';

import { api } from '@/api/client';
import { apiErrorMessage } from '@/api/error';
import { productLabel } from '@/api/products';
import {
  feeAt,
  feeChangeConflict,
  ITEM_NUMBER_FIELDS,
  itemFieldName,
  monthsFromNow,
  openItems,
  parseAmount,
  toFeeDraft,
  validateItems,
  type ItemNumberField,
  type RentalContractDetail,
} from '@/api/rentalContracts';
import FieldError from '@/components/form/FieldError';
import ItemFeeField from '@/components/rental-contracts/ItemFeeField';
import Button from '@/components/ui/Button';

interface ChangeFeesFormProps {
  contract: RentalContractDetail;
  onDone: () => void;
  onCancel: () => void;
}

// 요금 변경: 적용할 달을 고르고 그 달 요금에서 바꿀 칸만 고친다. 바뀐 장비만 보낸다
function ChangeFeesForm({ contract, onDone, onCancel }: ChangeFeesFormProps) {
  const months = monthsFromNow(MONTH_COUNT);
  // 이번 달은 이미 청구했을 수 있어 다음 달을 먼저 고른다
  const [month, setMonth] = useState(months[1]);
  // 고친 칸만 담는다 (칸 이름별). 나머지는 그 달에 적용되는 요금을 보여 준다
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [requestError, setRequestError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const rows = openItems(contract.items).map((item) => {
    const before = toFeeDraft(feeAt(item, month));
    const draft = { ...before };
    for (const field of ITEM_NUMBER_FIELDS) draft[field] = edits[itemFieldName(item.asset.id, field)] ?? before[field];
    // 검침하는 색은 계약 중에 바꿀 수 없어서 요금이 있는 칸만 보인다
    const fields = ITEM_NUMBER_FIELDS.filter((field) => before[field] !== '');
    const isChanged = fields.some((field) => parseAmount(draft[field]) !== parseAmount(before[field]));
    return { item, draft, fields, isChanged };
  });

  const edit = (name: string, value: string) => {
    setEdits({ ...edits, [name]: value });
    setErrors({});
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const found = validateItems(
      rows.map(({ item, draft }) => ({ asset: item.asset, siteId: '', ...draft })),
      contract.allowanceMethod,
    );
    for (const { item, draft, fields } of rows) {
      for (const field of fields) {
        if (parseAmount(draft[field]) === null) found[itemFieldName(item.asset.id, field)] = '비워 둘 수 없어요';
      }
    }
    const changed = rows
      .filter((row) => row.isChanged)
      .map(({ item, draft }) => ({ itemId: item.id, ...toFeeInput(draft) }));
    if (Object.keys(found).length === 0) {
      const conflict = feeChangeConflict(contract, month, changed);
      if (changed.length === 0) found.form = '바꾼 요금이 없어요';
      else if (conflict) {
        found.form = `${monthLabel(conflict)}부터 적용하기로 한 요금과 초과 단가가 달라져요. 그 달 요금을 먼저 바꾸세요`;
      }
    }
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setRequestError('');
    setSubmitting(true);
    try {
      await api.post(`/rental-contracts/${contract.id}/fees`, { effectiveMonth: month, items: changed });
      onDone();
    } catch (err) {
      setRequestError(apiErrorMessage(err, '요금을 바꾸지 못했습니다. 화면을 새로 고친 뒤 다시 시도하세요'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate aria-label="요금 변경" className="space-y-4 rounded-lg bg-slate-50 p-4">
      <p className="text-sm font-semibold text-slate-950">
        요금 변경: 고른 달부터 새 요금을 써요. 그 전 달의 요금은 바뀌지 않아요
      </p>
      <label className="block max-w-xs space-y-2">
        <span className="block text-sm leading-none font-medium text-slate-950">적용 시작 월</span>
        <select
          value={month}
          onChange={(e) => {
            setMonth(e.target.value);
            setErrors({});
          }}
          className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-950"
        >
          {months.map((value, index) => (
            <option key={value} value={value}>
              {monthLabel(value)}
              {index === 0 && ' (이번 달)'}
            </option>
          ))}
        </select>
      </label>
      <ul className="space-y-2">
        {rows.map(({ item, draft, fields }) => (
          <li key={item.id} className="space-y-3 rounded-lg border border-slate-200 bg-white p-4">
            <p className="text-sm font-semibold text-slate-950">
              {item.asset.assetNo}
              <span className="ml-2 font-normal text-slate-500">{productLabel(item.asset.product)}</span>
            </p>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
              {fields.map((field) => (
                <ItemFeeField
                  key={field}
                  asset={item.asset}
                  field={field}
                  value={draft[field]}
                  onChange={(value) => edit(itemFieldName(item.asset.id, field), value)}
                  errors={errors}
                />
              ))}
            </div>
          </li>
        ))}
      </ul>
      {errors.form && <FieldError>{errors.form}</FieldError>}
      {requestError && (
        <p role="alert" className="text-sm text-red-500">
          {requestError}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={onCancel}>
          닫기
        </Button>
        <Button type="submit" disabled={submitting}>
          요금 바꾸기
        </Button>
      </div>
    </form>
  );
}

// 고를 수 있는 달 수 (이번 달부터 2년)
const MONTH_COUNT = 25;

function toFeeInput(draft: Record<ItemNumberField, string>) {
  return {
    monthlyFee: parseAmount(draft.monthlyFee) ?? 0,
    monoIncluded: parseAmount(draft.monoIncluded),
    monoUnitFee: parseAmount(draft.monoUnitFee),
    colorIncluded: parseAmount(draft.colorIncluded),
    colorUnitFee: parseAmount(draft.colorUnitFee),
  };
}

// 2027-01 → 2027년 1월
function monthLabel(month: string) {
  const [year, m] = month.split('-').map(Number);
  return `${year}년 ${m}월`;
}

export default ChangeFeesForm;
