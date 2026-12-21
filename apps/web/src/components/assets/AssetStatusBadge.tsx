import { ASSET_STATUS_LABEL, type AssetStatus } from '@/api/assets';

function AssetStatusBadge({ status }: { status: AssetStatus }) {
  return (
    <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${STATUS_CLASS[status]}`}>
      {ASSET_STATUS_LABEL[status]}
    </span>
  );
}

const STATUS_CLASS: Record<AssetStatus, string> = {
  AVAILABLE: 'bg-emerald-50 text-emerald-700',
  RENTED: 'bg-indigo-50 text-indigo-700',
  INSPECTING: 'bg-amber-50 text-amber-700',
  SOLD: 'bg-slate-100 text-slate-500',
  DISPOSED: 'bg-red-50 text-red-600',
};

export default AssetStatusBadge;
