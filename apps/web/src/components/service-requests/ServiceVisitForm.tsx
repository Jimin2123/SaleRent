import { useState } from 'react';

import { api } from '@/api/client';
import { PRODUCT_UNIT_LABEL, productLabel } from '@/api/products';
import { parseAmount } from '@/api/rentalContracts';
import type { StockItem } from '@/api/stocks';
import AmountField from '@/components/form/AmountField';
import SearchPicker from '@/components/form/SearchPicker';
import WorkRecordForm from '@/components/form/WorkRecordForm';
import TextButton from '@/components/ui/TextButton';

interface PartDraft {
  item: StockItem;
  // 입력한 글자 그대로
  quantity: string;
  unitPrice: string;
}

interface ServiceVisitFormProps {
  requestId: string;
  // 빌려준 장비의 AS인지. 소모품을 무상으로 주는 때가 많아 단가를 0원으로 채운다
  isRental: boolean;
  onDone: () => void;
}

// AS로 다녀온 날과 한 일, 쓴 소모품을 적는다. 쓴 소모품은 저장할 때 재고에서 빠지고 청구금액에 더해진다
function ServiceVisitForm({ requestId, isRental, onDone }: ServiceVisitFormProps) {
  const [parts, setParts] = useState<PartDraft[]>([]);
  // 품목 id별 수량·단가 오류
  const [errors, setErrors] = useState<Record<string, { quantity?: string; unitPrice?: string }>>({});

  const validateParts = () => {
    const found = parts.map(({ item, quantity, unitPrice }) => {
      const count = Number(parseAmount(quantity));
      const price = parseAmount(unitPrice);
      return {
        id: item.product.id,
        quantity: !(count >= 1)
          ? '1 이상 입력하세요'
          : count > item.quantity
            ? `재고가 ${stockLabel(item)}뿐이에요`
            : undefined,
        unitPrice:
          price === null
            ? '단가를 입력하세요. 무상이면 0'
            : Number.isNaN(price)
              ? '0 이상 정수로 입력하세요'
              : undefined,
      };
    });
    setErrors(Object.fromEntries(found.map(({ id, ...error }) => [id, error])));
    return found.every((error) => !error.quantity && !error.unitPrice);
  };

  return (
    <WorkRecordForm
      title="방문 기록"
      dateLabel="간 날"
      workPlaceholder="한 일, 예: 정착기 교환"
      validateMore={validateParts}
      onSubmit={async (visitedOn, work) => {
        await api.post(`/service-requests/${requestId}/visits`, {
          visitedOn,
          work,
          parts: parts.map(({ item, quantity, unitPrice }) => ({
            productId: item.product.id,
            quantity: parseAmount(quantity),
            unitPrice: parseAmount(unitPrice),
          })),
        });
        setParts([]);
        onDone();
      }}
    >
      <div className="space-y-2 pt-2">
        <SearchPicker<StockItem>
          label="쓴 소모품 (선택)"
          placeholder="토너·부품 이름을 넣고 엔터 (비우고 엔터면 전체)"
          path="/stocks"
          params={{ status: 'ACTIVE' }}
          itemLabel={(item) => `${productLabel(item.product)} · 재고 ${stockLabel(item)}`}
          excludeIds={parts.map(({ item }) => item.product.id)}
          onPick={(item) =>
            setParts([
              ...parts,
              { item, quantity: '1', unitPrice: isRental ? '0' : String(item.product.defaultSalePrice ?? '') },
            ])
          }
        />
        {parts.length > 0 && (
          <ul aria-label="쓴 소모품" className="divide-y divide-slate-100 rounded-md border border-slate-200 bg-white">
            {parts.map(({ item, quantity, unitPrice }) => {
              const { id, name, unit } = item.product;
              return (
                <li key={id} className="flex flex-wrap items-start gap-3 px-3 py-2 text-sm">
                  <span className="min-w-48 flex-1 py-2.5 break-words text-slate-950">
                    {productLabel(item.product)}
                    <span className="ml-2 text-slate-500">재고 {stockLabel(item)}</span>
                  </span>
                  <div className="w-32 flex-none">
                    <AmountField
                      aria-label={`${name} 수량`}
                      value={quantity}
                      onChange={(e) =>
                        setParts(parts.map((x) => (x.item === item ? { ...x, quantity: e.target.value } : x)))
                      }
                      error={errors[id]?.quantity}
                    />
                  </div>
                  <span className="flex-none py-2.5 text-slate-500">{PRODUCT_UNIT_LABEL[unit]}</span>
                  <div className="w-32 flex-none">
                    <AmountField
                      aria-label={`${name} 단가`}
                      value={unitPrice}
                      onChange={(e) =>
                        setParts(parts.map((x) => (x.item === item ? { ...x, unitPrice: e.target.value } : x)))
                      }
                      error={errors[id]?.unitPrice}
                    />
                  </div>
                  <span className="flex-none py-2.5 text-slate-500">원</span>
                  <TextButton
                    className="py-2.5"
                    aria-label={`${name} 빼기`}
                    onClick={() => setParts(parts.filter((x) => x.item !== item))}
                  >
                    빼기
                  </TextButton>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </WorkRecordForm>
  );
}

// 예: 1,200개
function stockLabel({ quantity, product }: StockItem) {
  return `${quantity.toLocaleString('ko-KR')}${PRODUCT_UNIT_LABEL[product.unit]}`;
}

export default ServiceVisitForm;
