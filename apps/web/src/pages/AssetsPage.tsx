import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';

import { ASSET_STATUS_LABEL, dateOnly, type AssetList } from '@/api/assets';
import { api } from '@/api/client';
import { apiErrorMessage } from '@/api/error';
import { productLabel, type Product } from '@/api/products';
import AssetStatusBadge from '@/components/assets/AssetStatusBadge';
import TextField from '@/components/form/TextField';
import PageHeader from '@/components/layout/PageHeader';
import Button from '@/components/ui/Button';
import ButtonLink from '@/components/ui/ButtonLink';
import Card from '@/components/ui/Card';
import EmptyRow from '@/components/ui/EmptyRow';
import Pagination from '@/components/ui/Pagination';
import useOptions from '@/hooks/useOptions';

// 검색어·필터·페이지는 주소(?q=&product=&status=&page=)에 둬서 새로고침·뒤로 가기에도 유지된다
function AssetsPage() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const product = params.get('product') ?? '';
  const status = params.get('status') ?? '';
  const page = Number(params.get('page')) || 1;
  // 단종 품목의 자산도 찾을 수 있게 상태와 상관없이 한 대씩 관리하는 품목을 모두 보인다
  const products = useOptions<Product>('/products', { trackingType: 'SERIAL' });
  const [list, setList] = useState<AssetList | null>(null);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    let ignore = false;
    api
      .get<AssetList>('/assets', {
        params: {
          q: q || undefined,
          productId: product || undefined,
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
        if (!ignore) setError(apiErrorMessage(err, '자산 목록을 불러오지 못했습니다'));
      });
    return () => {
      ignore = true;
    };
  }, [q, product, status, page]);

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
        title="자산"
        description="장비를 한 대씩 관리번호로 관리해요"
        actions={<ButtonLink to="/assets/new">+ 자산 등록</ButtonLink>}
      />

      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="품목"
          value={product}
          onChange={(e) => update({ product: e.target.value })}
          className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-950"
        >
          <option value="">모든 품목</option>
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              {productLabel(p)}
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
          {Object.entries(ASSET_STATUS_LABEL).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        {/* key로 주소의 검색어가 바뀌면(뒤로 가기 등) 입력 칸도 맞춘다 */}
        <form key={q} onSubmit={handleSearch} role="search" className="ml-auto flex w-full gap-2 sm:w-96">
          <TextField name="q" defaultValue={q} placeholder="관리번호 · 시리얼 · 품목" aria-label="자산 검색" />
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
                  <th className="px-4 py-3">관리번호</th>
                  <th className="px-4 py-3">품목</th>
                  <th className="px-4 py-3">시리얼</th>
                  <th className="px-4 py-3">매입일</th>
                  <th className="px-4 py-3">매입처</th>
                  <th className="px-4 py-3">상태</th>
                </tr>
              </thead>
              <tbody>
                {!list ? (
                  <EmptyRow colSpan={6} text="불러오는 중…" />
                ) : list.items.length === 0 ? (
                  <EmptyRow
                    colSpan={6}
                    text={q || product || status ? '조건에 맞는 자산이 없습니다' : '등록된 자산이 없습니다'}
                  />
                ) : (
                  list.items.map((a) => (
                    // 행 어디를 눌러도 상세로 간다. 키보드는 관리번호 링크로 들어간다
                    <tr
                      key={a.id}
                      onClick={() => navigate(`/assets/${a.id}`)}
                      className="cursor-pointer border-b border-slate-100 text-slate-950 last:border-0 hover:bg-slate-50"
                    >
                      <td className="px-4 py-3 font-medium">
                        <Link to={`/assets/${a.id}`} onClick={(e) => e.stopPropagation()} className="hover:underline">
                          {a.assetNo}
                        </Link>
                      </td>
                      <td className="px-4 py-3">
                        {a.product.name}
                        {a.product.spec && <span className="ml-2 text-slate-500">{a.product.spec}</span>}
                      </td>
                      <td className="px-4 py-3 text-slate-500">{a.serialNo ?? '—'}</td>
                      <td className="px-4 py-3 text-slate-500">{dateOnly(a.purchasedAt) ?? '—'}</td>
                      <td className="px-4 py-3 text-slate-500">{a.purchasedFromPartner?.name ?? '—'}</td>
                      <td className="px-4 py-3">
                        <AssetStatusBadge status={a.status} />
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

export default AssetsPage;
