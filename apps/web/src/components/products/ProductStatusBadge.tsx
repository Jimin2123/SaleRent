import { PRODUCT_STATUS_LABEL, type ProductStatus } from '@/api/products';

function ProductStatusBadge({ status }: { status: ProductStatus }) {
  return (
    <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${STATUS_CLASS[status]}`}>
      {PRODUCT_STATUS_LABEL[status]}
    </span>
  );
}

const STATUS_CLASS: Record<ProductStatus, string> = {
  ACTIVE: 'bg-emerald-50 text-emerald-700',
  DISCONTINUED: 'bg-slate-100 text-slate-500',
};

export default ProductStatusBadge;
