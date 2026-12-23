import { useEffect, useState } from 'react';
import { useParams } from 'react-router';

import { api } from '@/api/client';
import { apiErrorMessage } from '@/api/error';
import { categoryPath, PRODUCT_UNIT_LABEL } from '@/api/products';
import { MOVEMENT_REASON_LABEL, signed, type StockItem, type StockMovementList } from '@/api/stocks';
import PageHeader from '@/components/layout/PageHeader';
import StockChangeForm, { type StockChangeMode } from '@/components/stocks/StockChangeForm';
import Button from '@/components/ui/Button';
import ButtonLink from '@/components/ui/ButtonLink';
import Card from '@/components/ui/Card';
import EmptyRow from '@/components/ui/EmptyRow';
import Pagination from '@/components/ui/Pagination';
import useCurrentMember from '@/hooks/useCurrentMember';

// 품목별 재고: 지금 수량, 입고(누구나), 조정·폐기(매니저 이상, API도 막는다), 입출고 이력
function StockDetailPage() {
  const { productId } = useParams();
  const { isManager } = useCurrentMember();
  const [stock, setStock] = useState<StockItem | null>(null);
  const [movements, setMovements] = useState<StockMovementList | null>(null);
  const [page, setPage] = useState(1);
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);
  // 열린 입력 줄
  const [mode, setMode] = useState<StockChangeMode | null>(null);

  useEffect(() => {
    if (!productId) return;
    let ignore = false;
    Promise.all([
      api.get<StockItem>(`/stocks/${productId}`),
      api.get<StockMovementList>(`/stocks/${productId}/movements`, { params: { page, size: PAGE_SIZE } }),
    ])
      .then(([s, m]) => {
        if (ignore) return;
        setStock(s.data);
        setMovements(m.data);
        setError('');
      })
      .catch((err: unknown) => {
        if (!ignore) setError(apiErrorMessage(err, '재고를 불러오지 못했습니다'));
      });
    return () => {
      ignore = true;
    };
  }, [productId, page, version]);

  if (error) {
    return (
      <p role="alert" className="text-sm text-red-500">
        {error}
      </p>
    );
  }
  if (!stock || !movements) return <p className="text-sm text-slate-500">불러오는 중…</p>;
  const { product } = stock;

  return (
    <div className="space-y-4">
      <PageHeader
        title={product.name}
        description={[product.spec, categoryPath(product.category)].filter(Boolean).join(' · ')}
        actions={
          <>
            <Button onClick={() => setMode('PURCHASE')}>입고</Button>
            {isManager && (
              <>
                <Button variant="outline" onClick={() => setMode('ADJUSTMENT')}>
                  조정
                </Button>
                <Button variant="outline" onClick={() => setMode('DISPOSAL')} disabled={stock.quantity === 0}>
                  폐기
                </Button>
              </>
            )}
            <ButtonLink to="/stocks" variant="outline">
              재고 목록
            </ButtonLink>
          </>
        }
      />

      <Card>
        <p className="text-sm text-slate-500">지금 수량</p>
        <p className="mt-1 text-3xl font-extrabold text-slate-900">
          {stock.quantity.toLocaleString('ko-KR')}
          <span className="ml-1 text-base font-medium text-slate-500">{PRODUCT_UNIT_LABEL[product.unit]}</span>
        </p>
      </Card>

      {mode && (
        <StockChangeForm
          key={mode}
          productId={product.id}
          mode={mode}
          current={stock.quantity}
          unit={PRODUCT_UNIT_LABEL[product.unit]}
          onCancel={() => setMode(null)}
          onDone={() => {
            setMode(null);
            setPage(1);
            setVersion((v) => v + 1);
          }}
        />
      )}

      <Card title="입출고 이력" flush>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500">
              <tr>
                <th className="px-4 py-3">일시</th>
                <th className="px-4 py-3">구분</th>
                <th className="px-4 py-3 text-right">수량</th>
                <th className="px-4 py-3">메모</th>
                <th className="px-4 py-3">처리</th>
              </tr>
            </thead>
            <tbody>
              {movements.items.length === 0 ? (
                <EmptyRow colSpan={5} text="입출고 이력이 없습니다. 입고로 지금 있는 수량을 넣어 보세요" />
              ) : (
                movements.items.map((m) => (
                  <tr key={m.id} className="border-b border-slate-100 text-slate-950 last:border-0">
                    <td className="px-4 py-3 text-slate-500">{new Date(m.createdAt).toLocaleString('ko-KR')}</td>
                    <td className="px-4 py-3">{MOVEMENT_REASON_LABEL[m.reason]}</td>
                    <td
                      className={`px-4 py-3 text-right font-semibold ${
                        m.quantityDelta > 0 ? 'text-emerald-600' : 'text-red-500'
                      }`}
                    >
                      {signed(m.quantityDelta)}
                    </td>
                    <td className="px-4 py-3 text-slate-500">{m.memo ?? '—'}</td>
                    <td className="px-4 py-3 text-slate-500">{m.actorMember.user.name}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Pagination page={page} total={movements.total} size={PAGE_SIZE} onChange={setPage} />
    </div>
  );
}

const PAGE_SIZE = 20;

export default StockDetailPage;
