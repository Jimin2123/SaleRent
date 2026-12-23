import type { FormEvent } from 'react';

import { readCharge, type ChargeDraft, type ServiceRequestDetail } from '@/api/serviceRequests';
import AmountField from '@/components/form/AmountField';
import ChoiceOption from '@/components/form/ChoiceOption';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import { formatWon } from '@/utils/format';

interface ServiceChargeCardProps {
  request: ServiceRequestDetail;
  // 저장하지 않은 입력. 완료할 때 함께 저장하도록 화면이 갖고 있다
  draft: ChargeDraft;
  disabled: boolean;
  onChange: (draft: ChargeDraft) => void;
  onSave: () => void;
}

// AS로 받을 돈: 수리비와 방문해서 쓴 소모품, 부가세. 끝난 접수는 금액만 보여 준다
function ServiceChargeCard({ request, draft, disabled, onChange, onSave }: ServiceChargeCardProps) {
  const isOpen = request.closedAt === null;
  const { laborFee, hasVat, parts, amounts, errors, isValid, isChanged } = readCharge(request, draft);

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isValid) onSave();
  };

  return (
    <Card title="AS 청구금액" flush>
      <form aria-label="AS 청구금액" noValidate onSubmit={handleSubmit}>
        <ul className="divide-y divide-slate-100 border-b border-slate-200 text-sm">
          <li className={ROW}>
            <span className="min-w-48 flex-1 text-slate-950">수리비</span>
            {isOpen ? (
              <div className="w-40">
                <AmountField
                  aria-label="수리비"
                  placeholder="0"
                  value={laborFee}
                  onChange={(e) => onChange({ ...draft, laborFee: e.target.value })}
                  error={errors.laborFee}
                  className="text-right tabular-nums"
                />
              </div>
            ) : (
              <span className="tabular-nums">{formatWon(request.laborFee)}</span>
            )}
          </li>
          {parts.map(({ id, visitedOn, label, unitPrice, price, amount }) => (
            <li key={id} className={ROW}>
              <span className="min-w-48 flex-1 break-words text-slate-950">
                {label}
                <span className="ml-2 text-slate-500">{visitedOn} 방문</span>
              </span>
              {isOpen ? (
                <div className="flex items-center gap-2">
                  <span className="text-slate-500">단가</span>
                  <div className="w-40">
                    <AmountField
                      aria-label={`${visitedOn} ${label} 단가`}
                      value={unitPrice}
                      onChange={(e) => onChange({ ...draft, prices: { ...draft.prices, [id]: e.target.value } })}
                      error={errors[id]}
                      className="text-right tabular-nums"
                    />
                  </div>
                </div>
              ) : (
                <span className="text-slate-500 tabular-nums">단가 {formatWon(price)}</span>
              )}
              <span className="w-28 text-right text-slate-950 tabular-nums">{formatWon(amount)}</span>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-center gap-3 px-5 py-4 text-sm">
          {isOpen && (
            <>
              <div className="w-32">
                <ChoiceOption
                  type="checkbox"
                  label="부가세 받기"
                  checked={hasVat}
                  onChange={(e) => onChange({ ...draft, hasVat: e.target.checked })}
                />
              </div>
              {hasVat && (
                <span className="text-slate-500">
                  {request.vatIncluded ? '적은 금액에 들어 있어요' : '적은 금액에 10%를 더해요'}
                </span>
              )}
            </>
          )}
          <p className="ml-auto text-right text-slate-500">
            공급가액 {formatWon(amounts.supplyAmount)} + 부가세 {formatWon(amounts.vatAmount)} ={' '}
            <span className="font-bold text-slate-950">합계 {formatWon(amounts.totalAmount)}</span>
          </p>
          {isOpen && (
            <Button type="submit" variant="outline" disabled={disabled || !isChanged || !isValid}>
              금액 저장
            </Button>
          )}
        </div>
      </form>
    </Card>
  );
}

const ROW = 'flex flex-wrap items-center gap-3 px-5 py-3';

export default ServiceChargeCard;
