import { useState, type FormEvent } from 'react';

import { ASSET_STATUS_LABEL } from '@/api/assets';
import { api } from '@/api/client';
import { apiErrorMessage } from '@/api/error';
import { productLabel } from '@/api/products';
import {
  isOut,
  moveDateError,
  readCounters,
  today,
  type CounterKind,
  type RentalContractItem,
} from '@/api/rentalContracts';
import FieldError from '@/components/form/FieldError';
import TextField from '@/components/form/TextField';
import CounterFields from '@/components/rental-contracts/CounterFields';
import Button from '@/components/ui/Button';
import ButtonLink from '@/components/ui/ButtonLink';

interface MoveItemsFormProps {
  contractId: string;
  // start: 출고, end: 해지
  kind: CounterKind;
  // 출고하거나 해지할 수 있는 장비
  items: RentalContractItem[];
  onDone: () => void;
  onCancel: () => void;
}

// 출고·해지: 장비를 골라 날짜와 카운터를 넣고 한 번에 처리한다
// 해지는 나가 있는 장비면 돌려받고, 아직 나가지 않았거나 이미 반납한 장비면 계약에서 빼기만 한다
function MoveItemsForm({ contractId, kind, items, onDone, onCancel }: MoveItemsFormProps) {
  const label = kind === 'start' ? '출고' : '해지';
  // 대기 중이거나 이전 계약에서 넘어올 장비만 출고할 수 있다
  const isSelectable = (item: RentalContractItem) =>
    kind === 'end' || item.asset.status === 'AVAILABLE' || item.carryOver !== null;
  const needsCounters = (item: RentalContractItem) => kind === 'start' || isOut(item);
  // 출고는 보통 한꺼번에 하므로 모두 고르고, 해지는 되돌릴 수 없어서 한 대뿐일 때만 미리 고른다
  const [selectedIds, setSelectedIds] = useState(() =>
    kind === 'start' || items.length === 1 ? items.filter(isSelectable).map((item) => item.id) : [],
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [requestError, setRequestError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const toggle = (id: string, checked: boolean) =>
    setSelectedIds(checked ? [...selectedIds, id] : selectedIds.filter((x) => x !== id));

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const date = String(form.get('date') ?? '');
    const selected = items.filter((item) => selectedIds.includes(item.id));
    const found: Record<string, string> = {};
    const dateError = moveDateError(date, selected);
    if (dateError) found.date = dateError;
    if (selected.length === 0) found.items = `${label}할 장비를 고르세요`;
    const body = selected.map((item) => ({
      itemId: item.id,
      ...(needsCounters(item) && readCounters(form, item, kind, found)),
    }));
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setRequestError('');
    setSubmitting(true);
    try {
      await api.post(`/rental-contracts/${contractId}/${kind === 'start' ? 'dispatch' : 'terminate'}`, {
        date,
        items: body,
        reason: String(form.get('reason') ?? '').trim() || undefined,
      });
      onDone();
    } catch (err) {
      setRequestError(apiErrorMessage(err, '처리하지 못했습니다. 화면을 새로 고친 뒤 다시 시도하세요'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate aria-label={label} className="space-y-4 rounded-lg bg-slate-50 p-4">
      <p className="text-sm font-semibold text-slate-950">
        {kind === 'start' ? '출고: 나간 장비는 임대중이 돼요' : '해지: 돌아온 장비는 점검중이 되고, 되돌릴 수 없어요'}
      </p>
      <div className="grid gap-3 md:grid-cols-2">
        <TextField
          label={`${label}일`}
          required
          type="date"
          name="date"
          defaultValue={today()}
          max={today()}
          error={errors.date}
        />
        {kind === 'end' && <TextField label="사유" name="reason" placeholder="선택, 예: 폐업" maxLength={200} />}
      </div>
      <ul className="space-y-2">
        {items.map((item) => {
          const checked = selectedIds.includes(item.id);
          return (
            <li key={item.id} className="space-y-3 rounded-lg border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-sm text-slate-950">
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={!isSelectable(item)}
                    onChange={(e) => toggle(item.id, e.target.checked)}
                    className="size-4 accent-indigo-500"
                  />
                  <span className="font-semibold">{item.asset.assetNo}</span>
                  <span className="text-slate-500">{productLabel(item.asset.product)}</span>
                  {!isSelectable(item) && (
                    <span className="text-amber-700">
                      {ASSET_STATUS_LABEL[item.asset.status]}이라 지금은 출고할 수 없어요
                    </span>
                  )}
                  {item.carryOver && <span className="text-slate-500">이전 계약에서 반납 없이 이어 써요</span>}
                </label>
                {/* 점검 완료처럼 상태를 바꾸는 일은 자산 상세에서 한다 */}
                {!isSelectable(item) && (
                  <ButtonLink
                    to={`/assets/${item.asset.id}`}
                    variant="outline"
                    aria-label={`${item.asset.assetNo} 장비 보기`}
                  >
                    장비 보기
                  </ButtonLink>
                )}
              </div>
              {checked && needsCounters(item) && (
                <CounterFields item={item} assetNo={item.asset.assetNo} kind={kind} errors={errors} />
              )}
            </li>
          );
        })}
      </ul>
      {kind === 'end' && selectedIds.length === items.length && (
        <p role="status" className="text-sm font-semibold text-slate-950">
          남은 장비를 모두 해지해서 계약이 종료돼요
        </p>
      )}
      {errors.items && <FieldError>{errors.items}</FieldError>}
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
          {label}하기
        </Button>
      </div>
    </form>
  );
}

export default MoveItemsForm;
