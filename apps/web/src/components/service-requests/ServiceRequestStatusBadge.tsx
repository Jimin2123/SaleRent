import { SERVICE_REQUEST_STATUS_LABEL, type ServiceRequestStatus } from '@/api/serviceRequests';

function ServiceRequestStatusBadge({ status }: { status: ServiceRequestStatus }) {
  return (
    <span className={`rounded-md px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${STATUS_CLASS[status]}`}>
      {SERVICE_REQUEST_STATUS_LABEL[status]}
    </span>
  );
}

const STATUS_CLASS: Record<ServiceRequestStatus, string> = {
  OPEN: 'bg-sky-50 text-sky-700',
  IN_PROGRESS: 'bg-amber-50 text-amber-700',
  DONE: 'bg-emerald-50 text-emerald-700',
  CANCELED: 'bg-slate-100 text-slate-500',
};

export default ServiceRequestStatusBadge;
