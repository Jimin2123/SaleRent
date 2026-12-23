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
}

// AS로 다녀온 날과 한 일, 쓴 소모품을 적는다. 쓴 소모품은 저장할 때 재고에서 빠진다
function ServiceVisitForm({ requestId, onDone }: { requestId: string; onDone: () => void }) {
  const [parts, setParts] = useState<PartDraft[]>([]);
  // 품목 id별 수량 오류
  const [errors, setErrors] = useState<Record<string, string>>({});

  const validateParts = () => {
    const found: Record<string, string> = {};
    for (const { item, quantity } of parts) {
      if (!(Number(parseAmount(quantity)) >= 1)) found[item.product.id] = '1 이상 입력하세요';
      else if (Number(parseAmount(quantity)) > item.quantity)
        found[item.product.id] = `재고가 ${stockLabel(item)}뿐이에요`;
    }
    setErrors(found);
    return Object.keys(found).length === 0;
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
          parts: parts.map(({ item, quantity }) => ({ productId: item.product.id, quantity: parseAmount(quantity) })),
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
          onPick={(item) => setParts([...parts, { item, quantity: '1' }])}
        />
        {parts.length > 0 && (
          <ul aria-label="쓴 소모품" className="divide-y divide-slate-100 rounded-md border border-slate-200 bg-white">
            {parts.map(({ item, quantity }) => {
              const { id, name, unit } = item.product;
              return (
                <li key={id} className="flex items-start gap-3 px-3 py-2 text-sm">
                  <span className="min-w-0 flex-1 py-2.5 break-words text-slate-950">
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
                      error={errors[id]}
                    />
                  </div>
                  <span className="flex-none py-2.5 text-slate-500">{PRODUCT_UNIT_LABEL[unit]}</span>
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
