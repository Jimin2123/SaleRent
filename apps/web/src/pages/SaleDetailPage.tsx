import { useState } from 'react';
import { Link, useParams } from 'react-router';

import { dateOnly } from '@/api/assets';
import { api } from '@/api/client';
import { apiErrorMessage } from '@/api/error';
import { PAYMENT_METHOD_LABEL } from '@/api/partners';
import { PRODUCT_UNIT_LABEL, productLabel } from '@/api/products';
import { unpaidAmount, type SaleDetail } from '@/api/sales';
import PageHeader from '@/components/layout/PageHeader';
import SaleStatusBadge from '@/components/sales/SaleStatusBadge';
import ShipSaleForm from '@/components/sales/ShipSaleForm';
import Button from '@/components/ui/Button';
import ButtonLink from '@/components/ui/ButtonLink';
import Card from '@/components/ui/Card';
import DueDate from '@/components/ui/DueDate';
import InfoList from '@/components/ui/InfoList';
import useCurrentMember from '@/hooks/useCurrentMember';
import useFetch from '@/hooks/useFetch';
import { formatWon } from '@/utils/format';

// 판매 상세: 품목과 금액, 받을 돈, 출고 처리와 취소. 취소는 매니저 이상 (API도 막는다)
function SaleDetailPage() {
  const { id = '' } = useParams();
  const { isManager } = useCurrentMember();
  const { data: sale, error, reload } = useFetch<SaleDetail>(`/sales/${id}`, {}, '판매를 불러오지 못했습니다');
  const [requestError, setRequestError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (error) {
    return (
      <p role="alert" className="text-sm text-red-500">
        {error}
      </p>
    );
  }
  if (!sale) return <p className="text-sm text-slate-500">불러오는 중…</p>;

  const unpaid = unpaidAmount(sale);

  // 실패해도 다시 불러온다. 다른 직원이 먼저 처리했을 수 있다
  const run = async (action: 'ship' | 'cancel', body?: object) => {
    setRequestError('');
    setSubmitting(true);
    try {
      await api.post(`/sales/${sale.id}/${action}`, body);
    } catch (err) {
      setRequestError(apiErrorMessage(err, '처리하지 못했습니다. 다시 시도하세요'));
    } finally {
      setSubmitting(false);
      reload();
    }
  };

  const cancel = () => {
    const effect = sale.status === 'SHIPPED' ? '재고와 장비 상태가 되돌아가고, ' : '';
    if (window.confirm(`${sale.saleNo} 판매를 취소할까요? ${effect}취소한 판매는 다시 살릴 수 없어요`)) {
      void run('cancel');
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={`판매 ${sale.saleNo}`}
        description={sale.partner?.name ?? '거래처 없이 판매'}
        actions={
          <>
            <span className="flex items-center">
              <SaleStatusBadge status={sale.status} />
            </span>
            {isManager && sale.status !== 'CANCELED' && (
              <Button variant="outline" disabled={submitting} onClick={cancel}>
                판매 취소
              </Button>
            )}
            {sale.partner && unpaid > 0 && (
              <ButtonLink to={`/payments/new?partnerId=${sale.partner.id}`}>입금 기록</ButtonLink>
            )}
          </>
        }
      />
      {requestError && (
        <p role="alert" className="text-sm text-red-500">
          {requestError}
        </p>
      )}

      {sale.status === 'WAITING' && (
        <Card title="출고">
          <ShipSaleForm
            soldOn={sale.soldOn.slice(0, 10)}
            disabled={submitting}
            onShip={(shippedOn) => void run('ship', { shippedOn })}
          />
        </Card>
      )}

      <Card title="판매 품목" flush>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold whitespace-nowrap text-slate-500">
              <tr>
                <th className="px-4 py-3">품목</th>
                <th className="px-4 py-3">장비</th>
                <th className="px-4 py-3 text-right">수량</th>
                <th className="px-4 py-3 text-right">단가</th>
                <th className="px-4 py-3 text-right">금액</th>
              </tr>
            </thead>
            <tbody>
              {sale.items.map(({ id: itemId, product, asset, quantity, unitPrice, amount }) => (
                <tr key={itemId} className="border-b border-slate-100 text-slate-950">
                  <td className="px-4 py-3 font-medium">{productLabel(product)}</td>
                  <td className="px-4 py-3">
                    {asset ? (
                      <Link to={`/assets/${asset.id}`} className="hover:underline">
                        {asset.assetNo}
                      </Link>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {quantity.toLocaleString('ko-KR')}
                    {PRODUCT_UNIT_LABEL[product.unit]}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{formatWon(unitPrice)}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{formatWon(amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="px-4 py-4 text-right text-sm text-slate-500">
          공급가액 {formatWon(sale.supplyAmount)} + 부가세 {formatWon(sale.vatAmount)} ={' '}
          <span className="font-bold text-slate-950">합계 {formatWon(sale.totalAmount)}</span>
        </p>
      </Card>

      <Card title="판매 정보">
        <InfoList
          items={[
            [
              '거래처',
              sale.partner && (
                <Link key="partner" to={`/partners/${sale.partner.id}`} className="hover:underline">
                  {sale.partner.name}
                </Link>
              ),
            ],
            ['판매일', dateOnly(sale.soldOn)],
            ['출고일', dateOnly(sale.shippedOn)],
            ['받은 돈', paidText(sale)],
            ['받을 돈', unpaid > 0 && formatWon(unpaid)],
            ['결제 기한', <DueDate key="due" date={dateOnly(sale.dueDate)} active={unpaid > 0} />],
            ['메모', sale.memo],
            ['등록', `${new Date(sale.createdAt).toLocaleString('ko-KR')} · ${sale.actorMember.user.name}`],
            ...(sale.canceledAt
              ? [
                  [
                    '취소',
                    `${new Date(sale.canceledAt).toLocaleString('ko-KR')} · ${sale.canceledByMember?.user.name}`,
                  ] as [string, string],
                ]
              : []),
          ]}
        />
      </Card>
    </div>
  );
}

// 거래처 없는 판매는 받은 방법도 함께 보여 준다
function paidText({ paidAmount, paymentMethod }: SaleDetail) {
  if (paidAmount === 0) return null;
  return [formatWon(paidAmount), paymentMethod && PAYMENT_METHOD_LABEL[paymentMethod]].filter(Boolean).join(' · ');
}

export default SaleDetailPage;
