import { useId, useState, type FormEvent, type ReactNode } from 'react';

import { dateOnly } from '@/api/assets';
import { apiErrorMessage } from '@/api/error';
import type { PartnerContact } from '@/api/partners';
import type { RentedItem, ServiceRequestDetail, ServiceRequestInput } from '@/api/serviceRequests';
import FieldError from '@/components/form/FieldError';
import FormSection from '@/components/form/FormSection';
import TextField from '@/components/form/TextField';
import ContactPersonFields from '@/components/service-requests/ContactPersonFields';
import RentedItemPicker from '@/components/service-requests/RentedItemPicker';
import Button from '@/components/ui/Button';
import ButtonLink from '@/components/ui/ButtonLink';
import Card from '@/components/ui/Card';
import useFetch from '@/hooks/useFetch';
import useMembers from '@/hooks/useMembers';

interface ServiceRequestFormProps {
  partnerId: string;
  // 거래처 이름 줄
  partner: ReactNode;
  // 연락할 사람으로 고를 거래처 담당자
  contacts: PartnerContact[];
  // 주면 수정, 없으면 접수
  initial?: ServiceRequestDetail;
  // 접수할 때 미리 고를 장비
  defaultItemId?: string;
  submitLabel: string;
  cancelTo: string;
  onSubmit: (input: ServiceRequestInput) => Promise<void>;
}

// AS 접수·수정 폼. 필수는 장비와 증상뿐이고, 담당과 방문 예정일은 나중에 정해도 된다
function ServiceRequestForm(props: ServiceRequestFormProps) {
  const { partnerId, partner, contacts, initial, defaultItemId, submitLabel, cancelTo, onSubmit } = props;
  const { data: rentedItems, error: loadError } = useFetch<RentedItem[]>(
    '/service-requests/rented-items',
    { partnerId },
    '거래처의 장비를 불러오지 못했습니다',
  );
  const [itemId, setItemId] = useState<string | null>(
    initial ? (initial.rentalItem?.id ?? '') : (defaultItemId ?? null),
  );
  // 담당은 재직 중인 사람만 고른다. 지금 담당은 목록에 없어도(퇴사, 목록을 아직 못 받음) 선택지에 남겨 둔다
  const [assigneeId, setAssigneeId] = useState(initial?.assigneeMember?.id ?? '');
  const members = useMembers().filter((m) => m.status === 'ACTIVE');
  const assignee = initial?.assigneeMember;
  const [errors, setErrors] = useState<{ item?: string; symptom?: string }>({});
  const [requestError, setRequestError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const symptomErrorId = useId();

  if (loadError) {
    return (
      <p role="alert" className="text-sm text-red-500">
        {loadError}
      </p>
    );
  }
  if (!rentedItems) return <p className="text-sm text-slate-500">불러오는 중…</p>;

  // 접수한 뒤 회수한 장비도 그대로 둘 수 있다
  const current = initial?.rentalItem;
  const items =
    current && !rentedItems.some((item) => item.id === current.id) ? [current, ...rentedItems] : rentedItems;

  // 그사이 회수해서 목록에 없는 장비면 고르지 않은 것으로 본다
  const selectedId = itemId && !items.some((item) => item.id === itemId) ? null : itemId;

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const field = (name: string) => String(form.get(name) ?? '').trim();
    const symptom = field('symptom');
    const found = {
      item: selectedId === null ? '고장 난 장비를 고르세요' : undefined,
      symptom: symptom ? undefined : '증상을 입력하세요',
    };
    setErrors(found);
    if (found.item || found.symptom) return;

    setRequestError('');
    setSubmitting(true);
    try {
      await onSubmit({
        rentalItemId: selectedId || null,
        symptom,
        contactName: field('contactName') || null,
        contactPhone: field('contactPhone') || null,
        assigneeMemberId: assigneeId || null,
        visitDueOn: field('visitDueOn') || null,
      });
    } catch (err) {
      setRequestError(apiErrorMessage(err, '저장하지 못했습니다. 다시 시도하세요'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate>
      <Card>
        <FormSection title="고장 내용" description="어느 장비가 어떻게 고장 났는지">
          {partner}
          <RentedItemPicker items={items} value={selectedId} onChange={setItemId} error={errors.item} />
          <label className="block space-y-2">
            <span className="block text-sm leading-none font-medium text-slate-950">
              증상 <span className="text-red-500">*</span>
            </span>
            <textarea
              name="symptom"
              defaultValue={initial?.symptom}
              rows={3}
              maxLength={500}
              placeholder="예: 종이가 자꾸 걸려요"
              aria-invalid={errors.symptom ? true : undefined}
              aria-describedby={errors.symptom ? symptomErrorId : undefined}
              className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-950 placeholder:text-slate-400 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:outline-none aria-invalid:border-red-500"
            />
            {errors.symptom && <FieldError id={symptomErrorId}>{errors.symptom}</FieldError>}
          </label>
        </FormSection>

        <FormSection title="연락할 사람" description="방문 전에 전화할 거래처 직원 (선택)">
          <ContactPersonFields
            contacts={contacts}
            defaultName={initial?.contactName ?? ''}
            defaultPhone={initial?.contactPhone ?? ''}
          />
        </FormSection>

        <FormSection title="방문 계획" description="아직 정하지 않았으면 비워 두세요">
          <div className="grid gap-4 md:grid-cols-2">
            <label className="block space-y-2">
              <span className="block text-sm leading-none font-medium text-slate-950">담당 직원</span>
              <select
                value={assigneeId}
                onChange={(e) => setAssigneeId(e.target.value)}
                className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-950"
              >
                <option value="">미정</option>
                {assignee && !members.some((m) => m.id === assignee.id) && (
                  <option value={assignee.id}>{assignee.user.name}</option>
                )}
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
            <TextField
              label="방문 예정일"
              type="date"
              name="visitDueOn"
              defaultValue={dateOnly(initial?.visitDueOn ?? null) ?? ''}
            />
          </div>
        </FormSection>
      </Card>
      {requestError && (
        <p role="alert" className="mt-4 text-sm text-red-500">
          {requestError}
        </p>
      )}
      <div className="mt-4 flex justify-end gap-2">
        <ButtonLink to={cancelTo} variant="outline">
          취소
        </ButtonLink>
        <Button type="submit" disabled={submitting}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}

export default ServiceRequestForm;
