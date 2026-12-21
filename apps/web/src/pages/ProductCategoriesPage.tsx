import { Fragment, useState } from 'react';

import { api } from '@/api/client';
import { apiErrorMessage } from '@/api/error';
import type { ProductCategory } from '@/api/products';
import PageHeader from '@/components/layout/PageHeader';
import CategoryFormRow from '@/components/products/CategoryFormRow';
import Button from '@/components/ui/Button';
import ButtonLink from '@/components/ui/ButtonLink';
import Card from '@/components/ui/Card';
import EmptyRow from '@/components/ui/EmptyRow';
import TextButton from '@/components/ui/TextButton';
import useCurrentMember from '@/hooks/useCurrentMember';
import useProductCategories from '@/hooks/useProductCategories';

// 품목 분류 관리. 대분류 > 중분류 2단계까지. 만들기는 누구나, 수정·사용 중지는 매니저 이상 (API도 막는다)
// 더 쓰지 않는 분류는 지우지 않고 사용 중지한다 (기존 품목이 계속 가리킨다)
function ProductCategoriesPage() {
  const { categories, error, reload } = useProductCategories();
  const { isManager } = useCurrentMember();
  // 지금 열린 입력 줄: 대분류 추가, 어느 대분류 밑 중분류 추가, 어느 분류 수정
  const [editing, setEditing] = useState<Editing | null>(null);
  const [actionError, setActionError] = useState('');

  const save = async (send: () => Promise<unknown>) => {
    await send();
    setEditing(null);
    reload();
  };

  const toggleActive = async (category: ProductCategory) => {
    setActionError('');
    try {
      await api.patch(`/product-categories/${category.id}`, { isActive: !category.isActive });
      reload();
    } catch (err) {
      setActionError(apiErrorMessage(err, '사용 여부를 바꾸지 못했습니다'));
    }
  };

  const isEditing = (kind: Editing['kind'], id: string | null) => editing?.kind === kind && editing.id === id;

  const row = (category: ProductCategory, isChild: boolean) =>
    isEditing('edit', category.id) ? (
      <CategoryFormRow
        key={category.id}
        initial={category}
        indent={isChild}
        placeholder="분류 이름"
        onCancel={() => setEditing(null)}
        onSubmit={(body) => save(() => api.patch(`/product-categories/${category.id}`, body))}
      />
    ) : (
      <tr key={category.id} className="border-b border-slate-100 last:border-0">
        <td className={`px-4 py-3 ${isChild ? 'pl-10 text-slate-700' : 'font-medium text-slate-950'}`}>
          {isChild && <span className="mr-1 text-slate-400">└</span>}
          {category.name}
        </td>
        <td className="px-4 py-3 text-slate-500">{category.sortOrder}</td>
        <td className="px-4 py-3">
          <span
            className={`rounded-md px-2 py-0.5 text-xs font-semibold ${
              category.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
            }`}
          >
            {category.isActive ? '사용' : '사용 중지'}
          </span>
        </td>
        <td className="px-4 py-3 text-right">
          <div className="flex justify-end gap-3">
            {!isChild && (
              <TextButton onClick={() => setEditing({ kind: 'child', id: category.id })}>+ 중분류</TextButton>
            )}
            {isManager && (
              <>
                <TextButton onClick={() => setEditing({ kind: 'edit', id: category.id })}>수정</TextButton>
                <TextButton onClick={() => void toggleActive(category)}>
                  {category.isActive ? '사용 중지' : '다시 사용'}
                </TextButton>
              </>
            )}
          </div>
        </td>
      </tr>
    );

  return (
    <div className="space-y-4">
      <PageHeader
        title="품목 분류"
        description={
          isManager
            ? '대분류와 그 밑 중분류까지 만들 수 있어요'
            : '분류는 누구나 만들 수 있고, 고치거나 사용 중지는 매니저 이상만 할 수 있어요'
        }
        actions={
          <>
            <ButtonLink to="/products" variant="outline">
              품목 목록
            </ButtonLink>
            <Button onClick={() => setEditing({ kind: 'top', id: null })}>+ 대분류</Button>
          </>
        }
      />
      {(error || actionError) && (
        <p role="alert" className="text-sm text-red-500">
          {error || actionError}
        </p>
      )}
      <Card flush>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500">
              <tr>
                <th className="px-4 py-3">분류명</th>
                <th className="w-24 px-4 py-3">순서</th>
                <th className="w-28 px-4 py-3">상태</th>
                <th className="px-4 py-3">
                  <span className="sr-only">작업</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {isEditing('top', null) && (
                <CategoryFormRow
                  placeholder="대분류 이름 (예: 복합기)"
                  onCancel={() => setEditing(null)}
                  onSubmit={(body) => save(() => api.post('/product-categories', body))}
                />
              )}
              {!categories ? (
                <EmptyRow colSpan={4} text="불러오는 중…" />
              ) : categories.length === 0 && !editing ? (
                <EmptyRow colSpan={4} text="등록된 분류가 없습니다" />
              ) : (
                categories.map((top) => (
                  <Fragment key={top.id}>
                    {row(top, false)}
                    {top.children.map((child) => row(child, true))}
                    {isEditing('child', top.id) && (
                      <CategoryFormRow
                        indent
                        placeholder={`${top.name}의 중분류 이름 (예: 컬러)`}
                        onCancel={() => setEditing(null)}
                        onSubmit={(body) => save(() => api.post('/product-categories', { ...body, parentId: top.id }))}
                      />
                    )}
                  </Fragment>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

// top: 대분류 추가, child: id 대분류 밑 중분류 추가, edit: id 분류 수정
interface Editing {
  kind: 'top' | 'child' | 'edit';
  id: string | null;
}

export default ProductCategoriesPage;
