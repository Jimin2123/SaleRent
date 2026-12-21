import { useCallback, useEffect, useState } from 'react';

import { api } from '@/api/client';
import { apiErrorMessage } from '@/api/error';
import type { Product } from '@/api/products';

// 품목 하나를 불러온다. reload를 부르면 다시 불러온다
function useProduct(id: string | undefined) {
  const [product, setProduct] = useState<Product | null>(null);
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!id) return;
    let ignore = false;
    api
      .get<Product>(`/products/${id}`)
      .then(({ data }) => {
        if (ignore) return;
        setProduct(data);
        setError('');
      })
      .catch((err: unknown) => {
        if (!ignore) setError(apiErrorMessage(err, '품목을 불러오지 못했습니다'));
      });
    return () => {
      ignore = true;
    };
  }, [id, version]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);

  return { product, error, reload };
}

export default useProduct;
