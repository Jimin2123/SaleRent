import { useNavigate } from 'react-router';

import { api } from '@/api/client';
import PageHeader from '@/components/layout/PageHeader';
import ProductForm from '@/components/products/ProductForm';

function ProductNewPage() {
  const navigate = useNavigate();

  return (
    // 폼 화면은 입력 칸이 지나치게 길어지지 않게 최대 1024px로 가운데 둔다
    <div className="mx-auto max-w-5xl space-y-4">
      <PageHeader title="품목 등록" description="장비·소모품·서비스 항목을 등록해요" />
      <ProductForm
        submitLabel="등록"
        cancelTo="/products"
        onSubmit={async (input) => {
          await api.post('/products', input);
          navigate('/products');
        }}
      />
    </div>
  );
}

export default ProductNewPage;
