import { PRODUCT_UNIT_LABEL, productLabel } from '@/api/products';
import {
  draftAmount,
  quantityFieldName,
  toSaleItemDraft,
  unitPriceFieldName,
  type SaleItemDraft,
  type SellableItem,
} from '@/api/sales';
import AmountField from '@/components/form/AmountField';
import SearchPicker from '@/components/form/SearchPicker';
import { formatWon } from '@/utils/format';

interface SaleItemsEditorProps {
  items: SaleItemDraft[];
  onChange: (items: SaleItemDraft[]) => void;
  // 칸 이름별 오류. 하나도 안 담았으면 items
  errors: Record<string, string>;
}

// 판매할 품목과 장비, 수량과 단가를 입력한다. 장비는 한 대씩이라 수량 칸이 없다
function SaleItemsEditor({ items, onChange, errors }: SaleItemsEditorProps) {
  const update = (id: string, changes: Partial<SaleItemDraft>) =>
    onChange(items.map((draft) => (draft.item.id === id ? { ...draft, ...changes } : draft)));

  return (
    <div className="space-y-3">
      {items.map((draft) => {
        const { item, quantity, unitPrice } = draft;
        const name = item.asset?.assetNo ?? item.name;
        return (
          <fieldset key={item.id} aria-label={name} className="space-y-3 rounded-lg border border-slate-200 p-4">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-semibold text-slate-950">
                {productLabel(item)}
                <span className="ml-2 font-normal text-slate-500">{itemNote(item)}</span>
              </span>
              <button
                type="button"
                onClick={() => onChange(items.filter((x) => x.item.id !== item.id))}
                className="flex-none text-sm text-slate-500 hover:text-red-500"
                aria-label={`${name} 빼기`}
              >
                빼기
              </button>
            </div>
            <div className="grid grid-cols-3 gap-3">
              {item.asset ? (
                <div className="space-y-2 text-sm">
                  <span className="block leading-none font-medium text-slate-950">수량</span>
                  <span className="flex h-10 items-center text-slate-950">1대</span>
                </div>
              ) : (
                <AmountField
                  label={`수량 (${PRODUCT_UNIT_LABEL[item.unit]})`}
                  name={quantityFieldName(item.id)}
                  value={quantity}
                  onChange={(e) => update(item.id, { quantity: e.target.value })}
                  error={errors[quantityFieldName(item.id)]}
                />
              )}
              <AmountField
                label="단가 (원)"
                name={unitPriceFieldName(item.id)}
                value={unitPrice}
                onChange={(e) => update(item.id, { unitPrice: e.target.value })}
                error={errors[unitPriceFieldName(item.id)]}
              />
              <div className="space-y-2 text-right text-sm">
                <span className="block leading-none font-medium text-slate-950">금액</span>
                <span className="flex h-10 items-center justify-end font-medium text-slate-950 tabular-nums">
                  {formatWon(draftAmount(draft))}
                </span>
              </div>
            </div>
          </fieldset>
        );
      })}
      <SearchPicker<SellableItem>
        label="품목·장비 추가"
        required={items.length === 0}
        placeholder="품목 · 관리번호 · 시리얼을 넣고 엔터 (비우고 엔터면 전체)"
        path="/sales/sellables"
        params={{}}
        itemLabel={(item) => [productLabel(item), itemNote(item)].filter(Boolean).join(' · ')}
        excludeIds={items.map((draft) => draft.item.id)}
        onPick={(item) => onChange([...items, toSaleItemDraft(item)])}
        error={errors.items}
      />
    </div>
  );
}

// 장비면 관리번호와 시리얼, 수량 품목이면 지금 재고
function itemNote({ asset, stock, unit }: SellableItem) {
  if (asset) return [asset.assetNo, asset.serialNo].filter(Boolean).join(' · ');
  return stock === null ? '' : `재고 ${stock.toLocaleString('ko-KR')}${PRODUCT_UNIT_LABEL[unit]}`;
}

export default SaleItemsEditor;
