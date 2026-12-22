import type { AllocatableInvoice, AllocationValues, readAllocations } from '@/api/payments';
import TextField from '@/components/form/TextField';
import { formatWon } from '@/utils/format';
import { monthLabel } from '@/utils/month';

interface AllocationFieldsProps {
  invoices: AllocatableInvoice[];
  values: AllocationValues;
  // 입력값을 읽은 결과. 칸별 오류와 남는 돈을 보여 준다
  result: ReturnType<typeof readAllocations>;
  onChange: (values: AllocationValues) => void;
}

// 받은 돈을 어느 청구서에 얼마 쓸지 적는 칸. 저장하기 전에 남는 돈을 바로 보여 준다
function AllocationFields({ invoices, values, result, onChange }: AllocationFieldsProps) {
  const { errors, unusedAmount } = result;
  return (
    <div className="space-y-3">
      <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
        {invoices.map((invoice) => {
          const label = monthLabel(invoice.month.slice(0, 7));
          return (
            <li key={invoice.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
              <div className="flex-1">
                <p className="font-medium text-slate-950">
                  {label}
                  {invoice.isOverdue && (
                    <span className="ml-2 rounded-md bg-red-50 px-1.5 py-0.5 text-xs font-semibold text-red-600">
                      기한 지남
                    </span>
                  )}
                </p>
                <p className="text-slate-500">받을 돈 {formatWon(invoice.unpaidAmount)}</p>
              </div>
              <div className="w-48">
                <TextField
                  aria-label={`${label}에 쓸 금액`}
                  value={values[invoice.id] ?? ''}
                  onChange={(e) => onChange({ ...values, [invoice.id]: e.target.value })}
                  error={errors[invoice.id]}
                  inputMode="numeric"
                  placeholder="0"
                  className="text-right tabular-nums"
                />
              </div>
            </li>
          );
        })}
      </ul>
      {unusedAmount < 0 ? (
        <p role="alert" className="text-right text-sm text-red-500">
          받은 금액보다 {formatWon(-unusedAmount)} 많이 썼어요
        </p>
      ) : (
        <p role="status" className="text-right text-sm text-slate-500">
          남는 돈 <span className="font-bold text-slate-950">{formatWon(unusedAmount)}</span>
          {unusedAmount > 0 && ' · 나중에 다른 청구서에 쓸 수 있어요'}
        </p>
      )}
    </div>
  );
}

export default AllocationFields;
