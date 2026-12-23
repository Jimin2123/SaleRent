import type { RentalContractList } from '@/api/rentalContracts';
import LastMonthNotice from '@/components/dashboard/LastMonthNotice';
import MonthTasks from '@/components/dashboard/MonthTasks';
import StartGuide from '@/components/dashboard/StartGuide';
import VisitLists from '@/components/dashboard/VisitLists';
import PageHeader from '@/components/layout/PageHeader';
import useFetch from '@/hooks/useFetch';
import { monthLabel, thisMonth } from '@/utils/month';

// 로그인 후 첫 화면. 이번 달에 할 일과 갈 곳을 모아 보여 준다
// 계약이 하나도 없으면 할 일도 없으므로 등록 순서를 대신 안내한다
function Dashboard() {
  const { data: contracts, error } = useFetch<RentalContractList>('/rental-contracts', { size: 1 }, LOAD_ERROR);

  if (!contracts && !error) return <p className="text-sm text-slate-500">불러오는 중…</p>;
  if (contracts?.total === 0) return <StartGuide />;
  return (
    <div className="space-y-4">
      <PageHeader title="대시보드" description={`${monthLabel(thisMonth())}에 할 일과 갈 곳을 모았어요`} />
      <LastMonthNotice />
      <MonthTasks />
      <VisitLists />
    </div>
  );
}

const LOAD_ERROR = '계약을 불러오지 못했습니다';

export default Dashboard;
