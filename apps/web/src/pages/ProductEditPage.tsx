import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';

import { api } from '@/api/client';
import { apiErrorMessage } from '@/api/error';
import { productLabel } from '@/api/products';
import PageHeader from '@/components/layout/PageHeader';
import ProductForm from '@/components/products/ProductForm';
import ProductStatusBadge from '@/components/products/ProductStatusBadge';
import Button from '@/components/ui/Button';
import useCurrentMember from '@/hooks/useCurrentMember';
import useProduct from '@/hooks/useProduct';

// 품목 수정. 단종·다시 판매는 매니저 이상에게만 보인다 (API도 막는다)
function ProductEditPage() {
  const { id } = useParams();
  const { product, error, reload } = useProduct(id);
  const { isManager } = useCurrentMember();
  const [statusError, setStatusError] = useState('');
  const navigate = useNavigate();

  const toggleStatus = async () => {
    if (!product) return;
    setStatusError('');
    try {
      await api.patch(`/products/${product.id}/status`, {
        status: product.status === 'ACTIVE' ? 'DISCONTINUED' : 'ACTIVE',
      });
      reload();
    } catch (err) {
      setStatusError(apiErrorMessage(err, '상태를 바꾸지 못했습니다'));
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <PageHeader
        title="품목 수정"
        description={product ? productLabel(product) : undefined}
        actions={
          product && (
            <div className="flex items-center gap-3">
              <ProductStatusBadge status={product.status} />
              {isManager && (
                <Button variant="outline" onClick={toggleStatus}>
                  {product.status === 'ACTIVE' ? '단종 처리' : '다시 판매'}
                </Button>
              )}
            </div>
          )
        }
      />
      {statusError && (
        <p role="alert" className="text-sm text-red-500">
          {statusError}
        </p>
      )}
      {error ? (
        <p role="alert" className="text-sm text-red-500">
          {error}
        </p>
      ) : (
        product && (
          // 상태만 바뀌어 다시 불러와도 입력 중인 값이 지워지지 않게 품목마다 한 번만 그린다
          <ProductForm
            key={product.id}
            initial={product}
            submitLabel="저장"
            cancelTo="/products"
            onSubmit={async (input) => {
              await api.patch(`/products/${product.id}`, input);
              navigate('/products');
            }}
          />
        )
      )}
    </div>
  );
}

export default ProductEditPage;
