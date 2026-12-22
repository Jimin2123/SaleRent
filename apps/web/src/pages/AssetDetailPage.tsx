import { useState } from 'react';
import { useParams } from 'react-router';

import {
  ASSET_STATUS_LABEL,
  canRevert,
  dateOnly,
  STATUS_ACTIONS,
  type AssetHistory,
  type StatusAction,
} from '@/api/assets';
import { api } from '@/api/client';
import { productLabel } from '@/api/products';
import AssetStatusBadge from '@/components/assets/AssetStatusBadge';
import ReasonForm from '@/components/assets/ReasonForm';
import PageHeader from '@/components/layout/PageHeader';
import RelatedContracts from '@/components/rental-contracts/RelatedContracts';
import RelatedServiceRequests from '@/components/service-requests/RelatedServiceRequests';
import Button from '@/components/ui/Button';
import ButtonLink from '@/components/ui/ButtonLink';
import Card from '@/components/ui/Card';
import EmptyRow from '@/components/ui/EmptyRow';
import InfoList from '@/components/ui/InfoList';
import TextButton from '@/components/ui/TextButton';
import useAsset from '@/hooks/useAsset';
import useCurrentMember from '@/hooks/useCurrentMember';
import { formatWon } from '@/utils/format';

// 자산 상세: 정보, 상태 변경, 상태 이력. 폐기·정정은 매니저 이상에게만 보인다 (API도 막는다)
function AssetDetailPage() {
  const { id } = useParams();
  const { asset, histories, error, reload } = useAsset(id);
  const { isManager } = useCurrentMember();
  // 사유를 받는 중인 상태 변경 또는 정정할 이력
  const [pendingAction, setPendingAction] = useState<StatusAction | null>(null);
  const [pendingRevert, setPendingRevert] = useState<AssetHistory | null>(null);

  if (error) {
    return (
      <p role="alert" className="text-sm text-red-500">
        {error}
      </p>
    );
  }
  if (!asset || !histories) return <p className="text-sm text-slate-500">불러오는 중…</p>;

  const actions = (STATUS_ACTIONS[asset.status] ?? []).filter((a) => isManager || !a.managerOnly);

  const done = () => {
    setPendingAction(null);
    setPendingRevert(null);
    reload();
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={asset.assetNo}
        description={productLabel(asset.product)}
        actions={
          <>
            <span className="flex items-center">
              <AssetStatusBadge status={asset.status} />
            </span>
            {actions.map((action) => (
              <Button
                key={action.to}
                variant="outline"
                onClick={() => {
                  setPendingRevert(null);
                  setPendingAction(action);
                }}
              >
                {action.label}
              </Button>
            ))}
            <ButtonLink to={`/assets/${asset.id}/edit`} variant="outline">
              수정
            </ButtonLink>
          </>
        }
      />

      {pendingAction && (
        <ReasonForm
          key={pendingAction.to}
          title={`${pendingAction.label}: ${ASSET_STATUS_LABEL[asset.status]} → ${ASSET_STATUS_LABEL[pendingAction.to]}`}
          confirmLabel={pendingAction.label}
          placeholder="사유 (선택, 예: 토너 누수 점검)"
          onCancel={() => setPendingAction(null)}
          onSubmit={async (reason) => {
            await api.post(`/assets/${asset.id}/status`, { status: pendingAction.to, reason });
            done();
          }}
        />
      )}

      <Card title="장비 정보">
        <InfoList
          items={[
            ['관리번호', asset.assetNo],
            ['품목', productLabel(asset.product)],
            ['시리얼', asset.serialNo],
            ['등록일', new Date(asset.createdAt).toLocaleDateString('ko-KR')],
            ['매입일', dateOnly(asset.purchasedAt)],
            ['매입가', asset.purchasePrice !== null && formatWon(asset.purchasePrice)],
            ['매입처', asset.purchasedFromPartner?.name ?? null],
            ['메모', asset.memo],
          ]}
        />
      </Card>

      <RelatedContracts assetId={asset.id} />

      <RelatedServiceRequests assetId={asset.id} />

      <Card title="상태 이력" flush>
        {pendingRevert && (
          <div className="border-b border-slate-200 p-4">
            <ReasonForm
              title={`정정: ${ASSET_STATUS_LABEL[pendingRevert.toStatus]} → ${
                pendingRevert.fromStatus && ASSET_STATUS_LABEL[pendingRevert.fromStatus]
              }로 되돌려요`}
              confirmLabel="정정"
              placeholder="사유 (선택, 예: 다른 장비를 잘못 고름)"
              onCancel={() => setPendingRevert(null)}
              onSubmit={async (reason) => {
                await api.post(`/assets/${asset.id}/histories/${pendingRevert.id}/revert`, { reason });
                done();
              }}
            />
          </div>
        )}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500">
              <tr>
                <th className="px-4 py-3">일시</th>
                <th className="px-4 py-3">변경</th>
                <th className="px-4 py-3">사유</th>
                <th className="px-4 py-3">처리</th>
                <th className="px-4 py-3">
                  <span className="sr-only">작업</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {histories.length === 0 ? (
                <EmptyRow colSpan={5} text="이력이 없습니다" />
              ) : (
                histories.map((h, index) => (
                  <tr key={h.id} className="border-b border-slate-100 text-slate-950 last:border-0">
                    <td className="px-4 py-3 text-slate-500">{new Date(h.createdAt).toLocaleString('ko-KR')}</td>
                    <td className="px-4 py-3">
                      {h.fromStatus ? `${ASSET_STATUS_LABEL[h.fromStatus]} → ` : '등록 → '}
                      {ASSET_STATUS_LABEL[h.toStatus]}
                      {h.revertsId && <span className="ml-2 text-xs font-semibold text-amber-600">정정</span>}
                      {h.revertedBy && <span className="ml-2 text-xs text-slate-400">(정정됨)</span>}
                    </td>
                    <td className="px-4 py-3 text-slate-500">{h.reason ?? '—'}</td>
                    <td className="px-4 py-3 text-slate-500">{h.actorMember.user.name}</td>
                    <td className="px-4 py-3 text-right">
                      {isManager && canRevert(h, index) && (
                        <TextButton
                          onClick={() => {
                            setPendingAction(null);
                            setPendingRevert(h);
                          }}
                        >
                          정정
                        </TextButton>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

export default AssetDetailPage;
