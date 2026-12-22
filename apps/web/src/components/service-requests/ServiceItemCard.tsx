import { useState } from 'react';
import { Link } from 'react-router';

import type { ServiceDetailItem } from '@/api/serviceRequests';
import MoveRecord from '@/components/rental-contracts/MoveRecord';
import ReplaceItemForm from '@/components/service-requests/ReplaceItemForm';
import ReturnItemForm from '@/components/service-requests/ReturnItemForm';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import InfoList from '@/components/ui/InfoList';

interface ServiceItemCardProps {
  requestId: string;
  item: ServiceDetailItem;
  // 끝난 접수에서는 결과만 보여 준다
  isOpen: boolean;
  onChanged: () => void;
}

// 고장 난 장비의 교체와 회수. 여기서 바꾸면 계약의 장비도 함께 바뀐다
function ServiceItemCard({ requestId, item, isOpen, onChanged }: ServiceItemCardProps) {
  const [panel, setPanel] = useState<'replace' | 'return' | null>(null);
  const { replacedBy } = item;
  const isReturned = item.returnedAt !== null;
  // 해지했거나 이미 다른 장비가 대신했으면 더 할 일이 없다
  const canReplace = isOpen && !item.terminatedAt && !replacedBy;

  const close = () => setPanel(null);
  const done = () => {
    close();
    onChanged();
  };

  return (
    <Card title="장비 교체·회수">
      <div className="space-y-4">
        <InfoList
          items={[
            ['회수', <MoveRecord key="return" item={item} kind="end" />],
            [
              '대신 나간 장비',
              replacedBy && (
                <>
                  <Link to={`/assets/${replacedBy.asset.id}`} className="font-medium hover:underline">
                    {replacedBy.asset.assetNo}
                  </Link>{' '}
                  <MoveRecord item={replacedBy} kind="start" />
                </>
              ),
            ],
            [
              '계약',
              <Link key="contract" to={`/rental-contracts/${item.contractId}`} className="hover:underline">
                계약 보기
              </Link>,
            ],
          ]}
        />
        {item.terminatedAt && <p className="text-sm text-slate-500">계약에서 해지한 장비예요</p>}
        {canReplace && !panel && (
          <div className="flex flex-wrap items-center gap-2">
            {isReturned ? (
              <>
                <Button variant="outline" onClick={() => setPanel('replace')}>
                  대체 장비 출고
                </Button>
                <p className="text-sm text-slate-500">
                  수리한 같은 장비를 다시 보내려면 먼저{' '}
                  <Link to={`/assets/${item.asset.id}`} className="text-indigo-600 hover:underline">
                    장비 상세
                  </Link>
                  에서 점검을 끝내세요
                </p>
              </>
            ) : (
              <>
                <Button variant="outline" onClick={() => setPanel('replace')}>
                  교체
                </Button>
                <Button variant="outline" onClick={() => setPanel('return')}>
                  회수만 하기
                </Button>
              </>
            )}
          </div>
        )}
        {canReplace && panel === 'replace' && (
          <ReplaceItemForm requestId={requestId} item={item} onDone={done} onCancel={close} />
        )}
        {canReplace && panel === 'return' && (
          <ReturnItemForm requestId={requestId} item={item} onDone={done} onCancel={close} />
        )}
      </div>
    </Card>
  );
}

export default ServiceItemCard;
