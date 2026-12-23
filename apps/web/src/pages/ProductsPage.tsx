import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';

import { api } from '@/api/client';
import { apiErrorMessage } from '@/api/error';
import {
  categoryPath,
  PRODUCT_STATUS_LABEL,
  PRODUCT_TYPE_LABEL,
  TRACKING_TYPE_LABEL,
  type ProductList,
} from '@/api/products';
import type { BillingSettings } from '@/api/rentalContracts';
import TextField from '@/components/form/TextField';
import PageHeader from '@/components/layout/PageHeader';
import CategoryOptions from '@/components/products/CategoryOptions';
import MarginRate from '@/components/products/MarginRate';
import ProductStatusBadge from '@/components/products/ProductStatusBadge';
import Button from '@/components/ui/Button';
import ButtonLink from '@/components/ui/ButtonLink';
import Card from '@/components/ui/Card';
import EmptyRow from '@/components/ui/EmptyRow';
import Pagination from '@/components/ui/Pagination';
import useFetch from '@/hooks/useFetch';
import useProductCategories from '@/hooks/useProductCategories';
import { formatWon } from '@/utils/format';

// 검색어·필터·페이지는 주소(?q=&category=&type=&status=&page=)에 둬서 새로고침·뒤로 가기에도 유지된다
function ProductsPage() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const category = params.get('category') ?? '';
  const type = params.get('type') ?? '';
  const status = params.get('status') ?? '';
  const page = Number(params.get('page')) || 1;
  const { categories } = useProductCategories();
  const { data: settings } = useFetch<BillingSettings>('/company/billing-settings', {}, '');
  const [list, setList] = useState<ProductList | null>(null);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    let ignore = false;
    api
      .get<ProductList>('/products', {
        params: {
          q: q || undefined,
          categoryId: category || undefined,
          productType: type || undefined,
          status: status || undefined,
          page,
          size: PAGE_SIZE,
        },
      })
      .then(({ data }) => {
        if (ignore) return;
        setList(data);
        setError('');
      })
      .catch((err: unknown) => {
        if (!ignore) setError(apiErrorMessage(err, '품목 목록을 불러오지 못했습니다'));
      });
    return () => {
      ignore = true;
    };
  }, [q, category, type, status, page]);

  // 바꾼 조건만 반영하고 페이지는 처음으로 돌린다
  const update = (changes: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries({ ...changes, page: changes.page ?? '' })) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    setParams(next);
  };

  const handleSearch = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    update({ q: String(new FormData(e.currentTarget).get('q') ?? '').trim() });
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="품목"
        description="장비·소모품·서비스 항목을 등록하고 찾아요"
        actions={
          <>
            <ButtonLink to="/products/categories" variant="outline">
              분류 관리
            </ButtonLink>
            <ButtonLink to="/products/new">+ 품목 등록</ButtonLink>
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="분류"
          value={category}
          onChange={(e) => update({ category: e.target.value })}
          className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-950"
        >
          <option value="">모든 분류</option>
          {categories && <CategoryOptions categories={categories} includeInactive />}
        </select>
        <select
          aria-label="종류"
          value={type}
          onChange={(e) => update({ type: e.target.value })}
          className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-950"
        >
          <option value="">모든 종류</option>
          {Object.entries(PRODUCT_TYPE_LABEL).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <select
          aria-label="상태"
          value={status}
          onChange={(e) => update({ status: e.target.value })}
          className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-950"
        >
          <option value="">모든 상태</option>
          {Object.entries(PRODUCT_STATUS_LABEL).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        {/* key로 주소의 검색어가 바뀌면(뒤로 가기 등) 입력 칸도 맞춘다 */}
        <form key={q} onSubmit={handleSearch} role="search" className="ml-auto flex w-full gap-2 sm:w-96">
          <TextField name="q" defaultValue={q} placeholder="품목명 · 규격" aria-label="품목 검색" />
          <Button type="submit" variant="outline">
            검색
          </Button>
        </form>
      </div>

      {error ? (
        <p role="alert" className="text-sm text-red-500">
          {error}
        </p>
      ) : (
        <Card flush>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500">
                <tr>
                  <th className="px-4 py-3">품목명</th>
                  <th className="px-4 py-3">분류</th>
                  <th className="px-4 py-3">종류</th>
                  <th className="px-4 py-3">관리 방식</th>
                  <th className="px-4 py-3">용도</th>
                  <th className="px-4 py-3 text-right">기본 판매가</th>
                  <th className="px-4 py-3">상태</th>
                </tr>
              </thead>
              <tbody>
                {!list ? (
                  <EmptyRow colSpan={7} text="불러오는 중…" />
                ) : list.items.length === 0 ? (
                  <EmptyRow
                    colSpan={7}
                    text={q || category || type || status ? '조건에 맞는 품목이 없습니다' : '등록된 품목이 없습니다'}
                  />
                ) : (
                  list.items.map((p) => (
                    // 행 어디를 눌러도 수정으로 간다. 키보드는 이름 링크로 들어간다
                    <tr
                      key={p.id}
                      onClick={() => navigate(`/products/${p.id}/edit`)}
                      className="cursor-pointer border-b border-slate-100 text-slate-950 last:border-0 hover:bg-slate-50"
                    >
                      <td className="px-4 py-3">
                        <Link
                          to={`/products/${p.id}/edit`}
                          onClick={(e) => e.stopPropagation()}
                          className="font-medium hover:underline"
                        >
                          {p.name}
                        </Link>
                        {p.spec && <span className="ml-2 text-slate-500">{p.spec}</span>}
                      </td>
                      <td className="px-4 py-3 text-slate-500">{categoryPath(p.category)}</td>
                      <td className="px-4 py-3 text-slate-500">{PRODUCT_TYPE_LABEL[p.productType]}</td>
                      <td className="px-4 py-3 text-slate-500">{TRACKING_TYPE_LABEL[p.trackingType]}</td>
                      <td className="px-4 py-3 text-slate-500">
                        {[p.isRentable && '렌탈', p.isSellable && '판매'].filter(Boolean).join(' · ')}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-500">
                        {p.defaultSalePrice === null ? '—' : formatWon(p.defaultSalePrice)}
                        <div>
                          <MarginRate
                            salePrice={p.defaultSalePrice}
                            purchasePrice={p.lastPurchasePrice}
                            vatIncluded={settings?.saleVatIncluded}
                          />
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <ProductStatusBadge status={p.status} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {list && (
        <Pagination page={page} total={list.total} size={PAGE_SIZE} onChange={(p) => update({ page: String(p) })} />
      )}
    </div>
  );
}

const PAGE_SIZE = 20;

export default ProductsPage;
