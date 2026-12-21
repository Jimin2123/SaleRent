import { useNavigate, useSearchParams } from 'react-router';

import type { Asset } from '@/api/assets';
import { api } from '@/api/client';
import AssetForm from '@/components/assets/AssetForm';
import PageHeader from '@/components/layout/PageHeader';

function AssetNewPage() {
  const navigate = useNavigate();
  // 품목 화면에서 넘어오면 ?product=로 품목을 골라 둔다
  const [params] = useSearchParams();

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <PageHeader title="자산 등록" description="이미 가진 장비도 품목만 골라 등록하고 나머지는 나중에 채워도 돼요" />
      <AssetForm
        defaultProductId={params.get('product') ?? ''}
        submitLabel="등록"
        cancelTo="/assets"
        onSubmit={async (input) => {
          const { data } = await api.post<Asset>('/assets', input);
          navigate(`/assets/${data.id}`);
        }}
      />
    </div>
  );
}

export default AssetNewPage;
