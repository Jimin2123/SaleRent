import type { ReactNode } from 'react';

import TextButton from '@/components/ui/TextButton';

export interface WorkRecord {
  id: string;
  // YYYY-MM-DD
  date: string;
  work: string;
  memberName: string;
  // 한 일 아래에 작게 보여 줄 내용. 예: 쓴 소모품
  note?: ReactNode;
  // 지우기 전에 더 알려 줄 내용
  removeNotice?: string;
}

interface WorkRecordListProps {
  records: WorkRecord[];
  // 기록 이름. 예: 방문 기록
  title: string;
  disabled?: boolean;
  // 없으면 지우기 버튼을 보여 주지 않는다
  onRemove?: (record: WorkRecord) => void;
}

// 다녀온 날과 한 일 목록 (AS 방문, 정기점검). 지우기 전에 한 번 더 묻는다
function WorkRecordList({ records, title, disabled, onRemove }: WorkRecordListProps) {
  const remove = (record: WorkRecord) => {
    const message = [`${record.date} ${title}을 지울까요? 지운 기록은 되살릴 수 없어요`, record.removeNotice]
      .filter(Boolean)
      .join('\n');
    if (window.confirm(message)) onRemove?.(record);
  };

  if (records.length === 0) return <p className="px-5 py-4 text-sm text-slate-500">아직 {title}이 없습니다</p>;
  return (
    <ul className="divide-y divide-slate-100 text-sm">
      {records.map((record) => (
        <li key={record.id} className="flex items-start gap-4 px-5 py-3">
          <span className="flex-none text-slate-500">{record.date}</span>
          <div className="min-w-0 flex-1 space-y-1 break-words">
            <p className="whitespace-pre-line text-slate-950">{record.work}</p>
            {record.note && <div className="text-slate-500">{record.note}</div>}
          </div>
          <span className="flex-none text-slate-500">{record.memberName}</span>
          {onRemove && (
            <TextButton
              disabled={disabled}
              onClick={() => remove(record)}
              aria-label={`${record.date} ${title} 지우기`}
            >
              지우기
            </TextButton>
          )}
        </li>
      ))}
    </ul>
  );
}

export default WorkRecordList;
