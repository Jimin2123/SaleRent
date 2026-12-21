import type { ProductCategoryTree } from '@/api/products';

interface CategoryOptionsProps {
  categories: ProductCategoryTree[];
  // 사용 중지한 분류도 보일지
  includeInactive?: boolean;
}

// <select> 안에 대분류와 그 밑 중분류를 들여 써서 나열한다. 대분류도 고를 수 있다
function CategoryOptions({ categories, includeInactive = false }: CategoryOptionsProps) {
  const visible = (c: { isActive: boolean }) => includeInactive || c.isActive;
  return categories.flatMap((top) => [
    visible(top) && (
      <option key={top.id} value={top.id}>
        {label(top)}
      </option>
    ),
    ...top.children.filter(visible).map((child) => (
      <option key={child.id} value={child.id}>
        {`\u3000└ ${label(child)}`}
      </option>
    )),
  ]);
}

function label(category: { name: string; isActive: boolean }) {
  return category.isActive ? category.name : `${category.name} (사용 중지)`;
}

export default CategoryOptions;
