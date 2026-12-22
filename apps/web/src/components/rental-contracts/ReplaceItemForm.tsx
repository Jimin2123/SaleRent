import { useState, type FormEvent } from 'react';

import type { Asset } from '@/api/assets';
import { api } from '@/api/client';
import { apiErrorMessage } from '@/api/error';
import { productLabel } from '@/api/products';
import { moveDateError, readCounters, today, type RentalContractItem } from '@/api/rentalContracts';
import SearchPicker from '@/components/form/SearchPicker';
import TextField from '@/components/form/TextField';
import CounterFields from '@/components/rental-contracts/CounterFields';
import Button from '@/components/ui/Button';
import TextButton from '@/components/ui/TextButton';

interface ReplaceItemFormProps {
  contractId: string;
  // 돌아오는 장비의 줄. 이미 반납한 장비면 새 장비만 내보낸다
  item: RentalContractItem;
  onDone: () => void;
  onCancel: () => void;
}

// 교체: 쓰던 장비를 돌려받고 대기 중인 다른 장비를 같은 장소와 요금으로 내보낸다
// 대체 장비 출고: 먼저 반납한 장비 대신 나중에 내보낸다
function ReplaceItemForm({ contractId, item, onDone, onCancel }: ReplaceItemFormProps) {
  const isReturned = item.returnedAt !== null;
  const title = isReturned ? '대체 장비 출고' : '교체';
  const [asset, setAsset] = useState<Asset | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [requestError, setRequestError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const date = String(form.get('date') ?? '');
    const found: Record<string, string> = {};
    const dateError = moveDateError(date, [item]);
    if (dateError) found.date = dateError;
    if (!asset) found.asset = '새로 나갈 장비를 고르세요';
    const returned = isReturned ? undefined : readCounters(form, item, 'end', found);
    const dispatched = asset ? readCounters(form, item, 'start', found) : {};
    setErrors(found);
    if (!asset || Object.keys(found).length > 0) return;

    setRequestError('');
    setSubmitting(true);
    try {
      await api.post(`/rental-contracts/${contractId}/items/${item.id}/replace`, {
        date,
        assetId: asset.id,
        returned,
        dispatched,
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
    <form onSubmit={handleSubmit} noValidate aria-label={title} className="space-y-4 rounded-lg bg-slate-50 p-4">
      <p className="text-sm font-semibold text-slate-950">
        {title}: 새 장비가 {isReturned && `${item.asset.assetNo} 대신 `}같은 설치 장소와 요금으로 나가요
      </p>
      <div className="grid gap-3 md:grid-cols-2">
        <TextField
          label={isReturned ? '출고일' : '교체일'}
          required
          type="date"
          name="date"
          defaultValue={today()}
          max={today()}
          error={errors.date}
          // 아래쪽 표에서 열어도 창이 보이도록 옮겨 간다
          autoFocus
        />
        <TextField label="사유" name="reason" placeholder="선택, 예: 정착기 고장" maxLength={200} />
      </div>
      <div className="grid items-start gap-3 md:grid-cols-2">
        {!isReturned && (
          <section className="space-y-3 rounded-lg border border-slate-200 bg-white p-4">
            <p className="text-sm text-slate-950">
              <span className="mr-2 text-slate-500">돌아오는 장비</span>
              <span className="font-semibold">{item.asset.assetNo}</span>
            </p>
            <CounterFields item={item} assetNo={item.asset.assetNo} kind="end" errors={errors} />
          </section>
        )}
        <section className="space-y-3 rounded-lg border border-slate-200 bg-white p-4">
          {asset ? (
            <>
              <div className="flex items-center justify-between gap-2 text-sm text-slate-950">
                <p>
                  <span className="mr-2 text-slate-500">새로 나가는 장비</span>
                  <span className="font-semibold">{asset.assetNo}</span>
                </p>
                <TextButton onClick={() => setAsset(null)} aria-label="새 장비 바꾸기">
                  바꾸기
                </TextButton>
              </div>
              <CounterFields key={asset.id} item={item} assetNo={asset.assetNo} kind="start" errors={errors} />
            </>
          ) : (
            <SearchPicker<Asset>
              label="새로 나가는 장비"
              required
              placeholder="관리번호 · 시리얼 · 품목을 넣고 엔터"
              path="/assets"
              params={{ rentable: 'true', status: 'AVAILABLE' }}
              itemLabel={(x) => [x.assetNo, productLabel(x.product), x.serialNo].filter(Boolean).join(' · ')}
              onPick={setAsset}
              error={errors.asset}
            />
          )}
        </section>
      </div>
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
          {isReturned ? '출고하기' : '교체하기'}
        </Button>
      </div>
    </form>
  );
}

export default ReplaceItemForm;
