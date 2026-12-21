import PageHeader from '@/components/layout/PageHeader';
import Card from '@/components/ui/Card';

// 재직 중인 회사가 없는 사용자(퇴사·정지)에게 회사 화면 대신 보여 준다
function NoCompanyNotice() {
  return (
    <div className="space-y-4">
      <PageHeader title="소속된 회사가 없어요" />
      <Card>
        <p className="text-sm text-slate-600">
          지금 재직 중인 회사가 없어 회사 화면을 볼 수 없어요. 회사에서 받은 초대 메일의 링크를 누르면 그 회사에 합류할
          수 있어요.
        </p>
      </Card>
    </div>
  );
}

export default NoCompanyNotice;
