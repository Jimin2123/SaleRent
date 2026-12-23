import { useSearchParams } from 'react-router';

import type { ReceivableDetail } from '@/api/payments';
import SearchPicker from '@/components/form/SearchPicker';
import PageHeader from '@/components/layout/PageHeader';
import PaymentForm from '@/components/payments/PaymentForm';
import Card from '@/components/ui/Card';
import useFetch from '@/hooks/useFetch';

// 입금 기록. 거래처는 주소(?partnerId=)에 둔다
function PaymentNewPage() {
  const [params, setParams] = useSearchParams();
  const partnerId = params.get('partnerId');

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <PageHeader title="입금 기록" />
      {partnerId ? (
        <PartnerPayment key={partnerId} partnerId={partnerId} onChangePartner={() => setParams({})} />
      ) : (
        <Card>
          {/* 거래를 멈춘 거래처도 밀린 돈을 낼 수 있어 상태로 거르지 않는다 */}
          <SearchPicker<{ id: string; name: string }>
            label="거래처"
            required
            placeholder="이름 · 사업자번호 · 전화를 넣고 엔터 (비우고 엔터면 전체)"
            path="/partners"
            params={{ role: 'CUSTOMER' }}
            itemLabel={(partner) => partner.name}
            onPick={(partner) => setParams({ partnerId: partner.id })}
          />
        </Card>
      )}
    </div>
  );
}

function PartnerPayment({ partnerId, onChangePartner }: { partnerId: string; onChangePartner: () => void }) {
  const { data, error, reload } = useFetch<ReceivableDetail>(
    `/receivables/${partnerId}`,
    {},
    '거래처의 받을 돈을 불러오지 못했습니다',
  );
  if (error) {
    return (
      <p role="alert" className="text-sm text-red-500">
        {error}
      </p>
    );
  }
  if (!data) return <p className="text-sm text-slate-500">불러오는 중…</p>;
  return <PaymentForm receivable={data} onChangePartner={onChangePartner} onStale={reload} />;
}

export default PaymentNewPage;
