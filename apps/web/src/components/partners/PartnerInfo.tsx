import { managerName, PAYMENT_METHOD_LABEL, type PartnerDetail } from '@/api/partners';
import Card from '@/components/ui/Card';
import { formatBusinessRegistrationNo } from '@/utils/format';

// 상세 화면의 기본 정보 탭. 비어 있는 항목은 —로 보여 준다
function PartnerInfo({ partner: p }: { partner: PartnerDetail }) {
  const isBusiness = p.partyType === 'BUSINESS';
  const address = p.address && [`(${p.zonecode})`, p.address, p.addressDetail].filter(Boolean).join(' ');

  return (
    <div className="space-y-4">
      <Card title="기본 정보">
        <InfoList
          items={[
            ['구분', isBusiness ? '사업자' : '개인'],
            ['거래처 종류', [p.isCustomer && '매출거래처', p.isSupplier && '매입거래처'].filter(Boolean).join(' · ')],
            [isBusiness ? '상호명' : '이름', p.name],
            ['전화번호', p.phone],
            ['이메일', p.email],
            ['주소', address],
            ['우리 쪽 담당 직원', p.managerMember && managerName(p.managerMember)],
            ['등록일', new Date(p.createdAt).toLocaleDateString('ko-KR')],
          ]}
        />
      </Card>
      {isBusiness && (
        <Card title="사업자 정보">
          <InfoList
            items={[
              ['사업자등록번호', p.businessRegistrationNo && formatBusinessRegistrationNo(p.businessRegistrationNo)],
              ['대표자명', p.representativeName],
              ['세금계산서 이메일', p.taxInvoiceEmail],
              ['업태 / 종목', [p.businessType, p.businessItem].filter(Boolean).join(' / ')],
            ]}
          />
        </Card>
      )}
      <Card title="기본 거래 조건">
        <InfoList
          items={[
            ['결제 수단', p.defaultPaymentMethod && PAYMENT_METHOD_LABEL[p.defaultPaymentMethod]],
            ['결제일', p.defaultPaymentDay && `매월 ${p.defaultPaymentDay}일`],
          ]}
        />
      </Card>
      <Card title="메모">
        <p className="text-sm whitespace-pre-wrap text-slate-950">{p.memo || '—'}</p>
      </Card>
    </div>
  );
}

function InfoList({ items }: { items: [string, string | null | false | 0][] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-8 gap-y-4 text-sm">
      {items.map(([label, value]) => (
        <div key={label} className="space-y-1">
          <dt className="text-slate-500">{label}</dt>
          <dd className="text-slate-950">{value || '—'}</dd>
        </div>
      ))}
    </dl>
  );
}

export default PartnerInfo;
