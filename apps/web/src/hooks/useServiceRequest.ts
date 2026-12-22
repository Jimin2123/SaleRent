import type { ServiceRequestDetail } from '@/api/serviceRequests';
import useFetch from '@/hooks/useFetch';

// AS 접수 상세(방문 기록 포함)를 불러온다. reload를 부르면 다시 불러온다
function useServiceRequest(id: string) {
  const {
    data: request,
    error,
    reload,
  } = useFetch<ServiceRequestDetail>(`/service-requests/${id}`, {}, 'AS 접수를 불러오지 못했습니다');
  return { request, error, reload };
}

export default useServiceRequest;
