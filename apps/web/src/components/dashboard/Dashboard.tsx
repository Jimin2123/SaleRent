import LastMonthNotice from '@/components/dashboard/LastMonthNotice';
import MonthTasks from '@/components/dashboard/MonthTasks';
import VisitLists from '@/components/dashboard/VisitLists';
import PageHeader from '@/components/layout/PageHeader';
import { monthLabel, thisMonth } from '@/utils/month';

// 로그인 후 첫 화면. 이번 달에 할 일과 갈 곳을 모아 보여 준다
function Dashboard() {
  return (
    <div className="space-y-4">
      <PageHeader title="대시보드" description={`${monthLabel(thisMonth())}에 할 일과 갈 곳을 모았어요`} />
      <LastMonthNotice />
      <MonthTasks />
      <VisitLists />
    </div>
  );
}

export default Dashboard;
