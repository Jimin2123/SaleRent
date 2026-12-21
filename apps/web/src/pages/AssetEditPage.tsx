import { useNavigate, useParams } from 'react-router';

import { api } from '@/api/client';
import AssetForm from '@/components/assets/AssetForm';
import PageHeader from '@/components/layout/PageHeader';
import useAsset from '@/hooks/useAsset';

// 자산 정보 수정. 상태는 상세 화면에서 바꾼다
function AssetEditPage() {
  const { id } = useParams();
  const { asset, error } = useAsset(id);
  const navigate = useNavigate();

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <PageHeader title="자산 수정" description={asset?.assetNo} />
      {error ? (
        <p role="alert" className="text-sm text-red-500">
          {error}
        </p>
      ) : (
        asset && (
          <AssetForm
            initial={asset}
            submitLabel="저장"
            cancelTo={`/assets/${asset.id}`}
            onSubmit={async (input) => {
              await api.patch(`/assets/${asset.id}`, input);
              navigate(`/assets/${asset.id}`);
            }}
          />
        )
      )}
    </div>
  );
}

export default AssetEditPage;
