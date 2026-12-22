import PageHeader from '@/components/layout/PageHeader';
import ReceivablesPanel from '@/components/payments/ReceivablesPanel';

function PaymentsPage() {
  return (
    <div className="space-y-4">
      <PageHeader title="수납" description="확정한 청구서의 돈을 받았는지 거래처별로 확인해요" />
      <ReceivablesPanel />
    </div>
  );
}

export default PaymentsPage;
