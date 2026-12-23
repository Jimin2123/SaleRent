import PageHeader from '@/components/layout/PageHeader';
import SaleForm from '@/components/sales/SaleForm';

function SaleNewPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <PageHeader title="판매 등록" />
      <SaleForm />
    </div>
  );
}

export default SaleNewPage;
