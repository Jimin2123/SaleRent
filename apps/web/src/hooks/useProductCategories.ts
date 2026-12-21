import { useCallback, useEffect, useState } from 'react';

import { api } from '@/api/client';
import { apiErrorMessage } from '@/api/error';
import type { ProductCategoryTree } from '@/api/products';

// 품목 분류 트리(사용 중지 포함)를 불러온다. reload를 부르면 다시 불러온다
function useProductCategories() {
  const [categories, setCategories] = useState<ProductCategoryTree[] | null>(null);
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let ignore = false;
    api
      .get<ProductCategoryTree[]>('/product-categories')
      .then(({ data }) => {
        if (ignore) return;
        setCategories(data);
        setError('');
      })
      .catch((err: unknown) => {
        if (!ignore) setError(apiErrorMessage(err, '분류를 불러오지 못했습니다'));
      });
    return () => {
      ignore = true;
    };
  }, [version]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);

  return { categories, error, reload };
}

export default useProductCategories;
