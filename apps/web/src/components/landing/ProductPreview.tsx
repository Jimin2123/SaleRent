import { PREVIEW, PREVIEW_STATUS } from '@/content/landing';

// 히어로 오른쪽의 검침 화면 예시. 이미지 대신 마크업으로 그려서 문구·숫자를 content에서 고칠 수 있다
function ProductPreview() {
  return (
    <figure className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.06),0_12px_32px_-16px_rgba(15,23,42,0.2)]">
      <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5">
        <span className="text-sm font-semibold text-slate-950">{PREVIEW.title}</span>
        <span className="text-xs text-slate-500 tabular-nums">{PREVIEW.period}</span>
      </div>

      <dl className="grid grid-cols-3 divide-x divide-slate-200 border-b border-slate-200">
        {PREVIEW.summary.map(({ label, value }) => (
          <div key={label} className="px-4 py-3">
            <dt className="text-xs text-slate-500">{label}</dt>
            <dd className="mt-0.5 text-lg font-semibold text-slate-950 tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[440px] text-left text-[13px] whitespace-nowrap">
          <thead className="text-xs text-slate-500">
            <tr>
              {PREVIEW.columns.map((column, i) => (
                <th
                  key={column}
                  scope="col"
                  className={`px-4 py-2 font-medium ${i === 2 || i === 3 ? 'text-right' : ''}`}
                >
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-slate-950">
            {PREVIEW.rows.map((row) => {
              const status = PREVIEW_STATUS[row.status];
              return (
                <tr key={row.partner}>
                  <td className="px-4 py-2.5 font-medium">{row.partner}</td>
                  <td className="px-4 py-2.5 text-slate-600">{row.device}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{row.mono || <Blank />}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{row.color || <Blank />}</td>
                  <td className="px-4 py-2.5">
                    <span className={`rounded px-1.5 py-0.5 text-xs font-medium ${status.className}`}>
                      {status.label}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <figcaption className="border-t border-slate-200 px-4 py-2 text-xs text-slate-500">{PREVIEW.caption}</figcaption>
    </figure>
  );
}

// 아직 입력하지 않은 검침 칸
function Blank() {
  return <span className="text-slate-400">미입력</span>;
}

export default ProductPreview;
