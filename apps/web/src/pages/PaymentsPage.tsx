import PageHeader from '@/components/layout/PageHeader';
import ReceivablesPanel from '@/components/payments/ReceivablesPanel';
import ButtonLink from '@/components/ui/ButtonLink';

function PaymentsPage() {
  return (
    <div className="space-y-4">
      <PageHeader
        title="수납"
        description="확정한 청구서의 돈을 받았는지 거래처별로 확인해요"
        actions={<ButtonLink to="/payments/new">+ 입금 기록</ButtonLink>}
      />
      <ReceivablesPanel />
    </div>
  );
}

export default PaymentsPage;
