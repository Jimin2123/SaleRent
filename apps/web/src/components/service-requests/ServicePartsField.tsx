import { PRODUCT_UNIT_LABEL, productLabel } from '@/api/products';
import { stockLabel, type PartDraft, type PartErrors } from '@/api/serviceRequests';
import type { StockItem } from '@/api/stocks';
import AmountField from '@/components/form/AmountField';
import SearchPicker from '@/components/form/SearchPicker';
import TextButton from '@/components/ui/TextButton';

interface ServicePartsFieldProps {
  parts: PartDraft[];
  errors: PartErrors;
  onChange: (parts: PartDraft[]) => void;
  // 고른 품목에 처음 채울 단가. 없으면 무상이라 단가를 받지 않는다
  defaultPrice?: (item: StockItem) => string;
}

// 방문해서 쓴 소모품을 재고에서 골라 수량과 단가를 적는다
function ServicePartsField({ parts, errors, onChange, defaultPrice }: ServicePartsFieldProps) {
  return (
    <div className="space-y-2 pt-2">
      <SearchPicker<StockItem>
        label="쓴 소모품 (선택)"
        placeholder="토너·부품 이름을 넣고 엔터 (비우고 엔터면 전체)"
        path="/stocks"
        params={{ status: 'ACTIVE' }}
        itemLabel={(item) => `${productLabel(item.product)} · 재고 ${stockLabel(item)}`}
        excludeIds={parts.map(({ item }) => item.product.id)}
        onPick={(item) => onChange([...parts, { item, quantity: '1', unitPrice: defaultPrice?.(item) ?? '0' }])}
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
                      onChange(parts.map((x) => (x.item === item ? { ...x, quantity: e.target.value } : x)))
                    }
                    error={errors[id]?.quantity}
                  />
                </div>
                <span className="flex-none py-2.5 text-slate-500">{PRODUCT_UNIT_LABEL[unit]}</span>
                {defaultPrice && (
                  <>
                    <div className="w-32 flex-none">
                      <AmountField
                        aria-label={`${name} 단가`}
                        value={unitPrice}
                        onChange={(e) =>
                          onChange(parts.map((x) => (x.item === item ? { ...x, unitPrice: e.target.value } : x)))
                        }
                        error={errors[id]?.unitPrice}
                      />
                    </div>
                    <span className="flex-none py-2.5 text-slate-500">원</span>
                  </>
                )}
                <TextButton
                  className="py-2.5"
                  aria-label={`${name} 빼기`}
                  onClick={() => onChange(parts.filter((x) => x.item !== item))}
                >
                  빼기
                </TextButton>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default ServicePartsField;
