import { ASSET_STATUS_LABEL, type Asset } from '@/api/assets';
import type { PartnerSite } from '@/api/partners';
import { productLabel } from '@/api/products';
import { emptyItem, type ItemDraft, type ItemNumberField } from '@/api/rentalContracts';
import SearchPicker from '@/components/form/SearchPicker';
import ItemFeeField from '@/components/rental-contracts/ItemFeeField';

interface ContractItemsEditorProps {
  items: ItemDraft[];
  // 계약 거래처의 장소 (비활성 포함)
  sites: PartnerSite[];
  onChange: (items: ItemDraft[]) => void;
  // 칸 이름별 오류. 장비를 하나도 안 담았으면 items
  errors: Record<string, string>;
}

// 계약에 담을 장비와 장비마다의 설치 장소·요금을 입력한다
function ContractItemsEditor({ items, sites, onChange, errors }: ContractItemsEditorProps) {
  const update = (assetId: string, changes: Partial<ItemDraft>) =>
    onChange(items.map((item) => (item.asset.id === assetId ? { ...item, ...changes } : item)));

  const feeField = (item: ItemDraft, field: ItemNumberField) => (
    <ItemFeeField
      asset={item.asset}
      field={field}
      value={item[field]}
      onChange={(value) => update(item.asset.id, { [field]: value })}
      errors={errors}
    />
  );

  return (
    <div className="space-y-3">
      {items.map((item) => (
        <fieldset
          key={item.asset.id}
          aria-label={item.asset.assetNo}
          className="space-y-3 rounded-lg border border-slate-200 p-4"
        >
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-semibold text-slate-950">
              {item.asset.assetNo}
              <span className="ml-2 font-normal text-slate-500">{productLabel(item.asset.product)}</span>
            </span>
            <button
              type="button"
              onClick={() => onChange(items.filter((x) => x.asset.id !== item.asset.id))}
              className="flex-none text-sm text-slate-500 hover:text-red-500"
              aria-label={`${item.asset.assetNo} 빼기`}
            >
              빼기
            </button>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {feeField(item, 'monthlyFee')}
            <label className="block space-y-2">
              <span className="block text-sm leading-none font-medium text-slate-950">설치 장소</span>
              <select
                aria-label={`${item.asset.assetNo} 설치 장소`}
                value={item.siteId}
                onChange={(e) => update(item.asset.id, { siteId: e.target.value })}
                className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-950"
              >
                <option value="">거래처 주소</option>
                {/* 비활성 장소는 새로 고를 수 없지만, 이미 고른 것은 보여 준다 */}
                {sites
                  .filter((site) => site.isActive || site.id === item.siteId)
                  .map((site) => (
                    <option key={site.id} value={site.id}>
                      {site.isActive ? site.name : `${site.name} (사용 안 함)`}
                    </option>
                  ))}
              </select>
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {feeField(item, 'monoIncluded')}
            {feeField(item, 'monoUnitFee')}
            {feeField(item, 'colorIncluded')}
            {feeField(item, 'colorUnitFee')}
          </div>
        </fieldset>
      ))}
      <SearchPicker<Asset>
        label="장비 추가"
        required={items.length === 0}
        placeholder="관리번호 · 시리얼 · 품목을 넣고 엔터"
        path="/assets"
        params={{ rentable: 'true' }}
        itemLabel={(asset) =>
          [asset.assetNo, productLabel(asset.product), asset.serialNo, ASSET_STATUS_LABEL[asset.status]]
            .filter(Boolean)
            .join(' · ')
        }
        excludeIds={items.map((item) => item.asset.id)}
        onPick={(asset) => onChange([...items, emptyItem(asset)])}
        error={errors.items}
      />
    </div>
  );
}

export default ContractItemsEditor;
