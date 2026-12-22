import { useEffect, useState, type FormEvent } from 'react';
import { useBlocker } from 'react-router';

import { api } from '@/api/client';
import { apiErrorMessage } from '@/api/error';
import {
  counterName,
  counterText,
  defaultReadOn,
  isChanged,
  lineCounters,
  validateReadings,
  type CounterDrafts,
  type MeterReadingLine,
  type MeterReadingList,
} from '@/api/meterReadings';
import { parseAmount } from '@/api/rentalContracts';
import TextField from '@/components/form/TextField';
import MeterReadingsTable from '@/components/meter-readings/MeterReadingsTable';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';

interface MeterReadingsFormProps {
  month: string;
  // null이면 불러오는 중
  list: MeterReadingList | null;
  emptyText: string;
  onChanged: () => void;
}

// 카운터를 여러 대 넣고 한 번에 저장한다. 고친 장비만 보낸다
function MeterReadingsForm({ month, list, emptyText, onChanged }: MeterReadingsFormProps) {
  const [drafts, setDrafts] = useState<CounterDrafts>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [requestError, setRequestError] = useState('');
  const [notice, setNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const changed = list?.items.filter((line) => isChanged(line, drafts)) ?? [];

  // 저장하지 않은 값이 있으면 달·페이지·화면을 옮기기 전에 물어본다
  const blocker = useBlocker(changed.length > 0);
  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    if (window.confirm('저장하지 않은 카운터가 있어요. 저장하지 않고 옮길까요?')) blocker.proceed();
    else blocker.reset();
  }, [blocker]);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const readOn = String(new FormData(e.currentTarget).get('readOn') ?? '');
    const found = validateReadings(changed, drafts, month, readOn);
    setErrors(found);
    setNotice('');
    setRequestError('');
    if (Object.keys(found).length > 0) return;

    setSubmitting(true);
    try {
      await api.post('/meter-readings', {
        month,
        readOn,
        items: changed.map((line) => ({
          itemId: line.itemId,
          ...Object.fromEntries(
            lineCounters(line).map(({ color }) => [color, parseAmount(counterText(line, color, drafts))]),
          ),
        })),
      });
      setNotice(`${changed.length}대를 저장했어요`);
      setDrafts({});
      onChanged();
    } catch (err) {
      setRequestError(apiErrorMessage(err, '저장하지 못했습니다. 화면을 새로 고친 뒤 다시 시도하세요'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleRemove = async (line: MeterReadingLine) => {
    if (!line.reading || !window.confirm(`${line.asset.assetNo}의 이 달 검침을 지울까요?`)) return;
    setNotice('');
    setRequestError('');
    try {
      await api.delete(`/meter-readings/${line.reading.id}`);
      // 지운 장비에서 고치던 값도 버린다
      const names = lineCounters(line).map(({ color }) => counterName(line.itemId, color));
      setDrafts((current) => Object.fromEntries(Object.entries(current).filter(([name]) => !names.includes(name))));
      setNotice(`${line.asset.assetNo}의 검침을 지웠어요`);
      onChanged();
    } catch (err) {
      setRequestError(apiErrorMessage(err, '지우지 못했습니다. 화면을 새로 고친 뒤 다시 시도하세요'));
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate aria-label="검침 입력">
      <Card flush>
        <div className="flex flex-wrap items-start gap-3 border-b border-slate-200 px-4 py-3">
          <label htmlFor="readOn" className="flex h-10 items-center text-sm font-medium text-slate-950">
            검침일
          </label>
          <div className="w-44">
            <TextField
              id="readOn"
              type="date"
              name="readOn"
              defaultValue={defaultReadOn(month)}
              min={`${month}-01`}
              error={errors.readOn}
            />
          </div>
          <Button type="submit" disabled={submitting || changed.length === 0}>
            {changed.length > 0 ? `${changed.length}대 저장` : '저장'}
          </Button>
          {notice && (
            <p role="status" className="flex h-10 items-center text-sm text-slate-500">
              {notice}
            </p>
          )}
          {requestError && (
            <p role="alert" className="flex min-h-10 items-center text-sm text-red-500">
              {requestError}
            </p>
          )}
        </div>
        <MeterReadingsTable
          list={list}
          emptyText={emptyText}
          drafts={drafts}
          errors={errors}
          onDraft={(name, value) => setDrafts((current) => ({ ...current, [name]: value }))}
          onRemove={handleRemove}
        />
      </Card>
    </form>
  );
}

export default MeterReadingsForm;
