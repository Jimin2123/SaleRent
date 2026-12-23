import { useState, type FormEvent } from 'react';
import { flushSync } from 'react-dom';
import { useNavigate } from 'react-router';

import { api } from '@/api/client';
import { apiErrorMessage } from '@/api/error';
import { parseAmount, today, type BillingSettings } from '@/api/rentalContracts';
import { draftAmount, saleAmounts, validateSaleItems, type SaleDetail, type SaleItemDraft } from '@/api/sales';
import ChoiceOption from '@/components/form/ChoiceOption';
import FormSection from '@/components/form/FormSection';
import SearchPicker from '@/components/form/SearchPicker';
import TextField from '@/components/form/TextField';
import PaymentMethodFields from '@/components/payments/PaymentMethodFields';
import SaleItemsEditor from '@/components/sales/SaleItemsEditor';
import Button from '@/components/ui/Button';
import ButtonLink from '@/components/ui/ButtonLink';
import Card from '@/components/ui/Card';
import TextButton from '@/components/ui/TextButton';
import useFetch from '@/hooks/useFetch';
import usePaymentMethod from '@/hooks/usePaymentMethod';
import { formatWon } from '@/utils/format';

// 판매 등록. 거래처와 품목만 고르면 저장할 수 있고, 저장하면 바로 출고된다
function SaleForm() {
  const navigate = useNavigate();
  const { data: settings } = useFetch<BillingSettings>('/company/billing-settings', {}, '');
  // 아직 고르지 않았으면 null, 거래처 없이 팔면 NO_PARTNER
  const [partner, setPartner] = useState<{ id: string; name: string } | typeof NO_PARTNER | null>(null);
  const [items, setItems] = useState<SaleItemDraft[]>([]);
  const [shipLater, setShipLater] = useState(false);
  const [paidNow, setPaidNow] = useState(false);
  const payment = usePaymentMethod();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [requestError, setRequestError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const isWalkIn = partner === NO_PARTNER;
  const itemsTotal = items.reduce((sum, item) => sum + draftAmount(item), 0);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formElement = e.currentTarget;
    const form = new FormData(formElement);
    const soldOn = String(form.get('soldOn') ?? '');
    const found = validateSaleItems(items, shipLater);
    if (!partner) found.partnerId = '거래처를 고르세요';
    if (!soldOn) found.soldOn = '날짜를 입력하세요';
    else if (soldOn > today()) found.soldOn = '오늘까지의 날짜만 넣을 수 있어요';
    // 오류를 바로 그린 뒤 첫 번째 잘못된 칸으로 옮겨 간다
    flushSync(() => setErrors(found));
    if (Object.keys(found).length > 0) {
      formElement.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      return;
    }

    setRequestError('');
    setSubmitting(true);
    try {
      const { data } = await api.post<SaleDetail>('/sales', {
        partnerId: isWalkIn ? null : partner?.id,
        soldOn,
        shipLater,
        ...((paidNow || isWalkIn) && { paymentMethod: payment.method }),
        ...(paidNow && !isWalkIn && { bankAccountId: payment.bankAccountId || null }),
        memo: String(form.get('memo') ?? '').trim() || null,
        items: items.map(({ item, quantity, unitPrice }) => ({
          ...(item.asset ? { assetId: item.id } : { productId: item.id }),
          quantity: parseAmount(quantity),
          unitPrice: parseAmount(unitPrice),
        })),
      });
      navigate(`/sales/${data.id}`);
    } catch (err) {
      setRequestError(apiErrorMessage(err, '입력한 내용을 다시 확인하세요'));
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} noValidate aria-label="판매 등록">
      <Card>
        <FormSection title="거래처" description="처음 온 손님이면 거래처 없이 팔 수 있어요">
          {partner ? (
            <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 px-4 py-3 text-sm">
              <span className="font-semibold text-slate-950">{isWalkIn ? '거래처 없이 판매' : partner.name}</span>
              <TextButton onClick={() => setPartner(null)} aria-label="거래처 바꾸기">
                바꾸기
              </TextButton>
            </div>
          ) : (
            <>
              <SearchPicker<{ id: string; name: string }>
                label="거래처"
                required
                placeholder="이름 · 사업자번호 · 전화를 넣고 엔터 (비우고 엔터면 전체)"
                path="/partners"
                params={{ role: 'CUSTOMER', status: 'ACTIVE' }}
                itemLabel={(p) => p.name}
                onPick={({ id, name }) => setPartner({ id, name })}
                error={errors.partnerId}
              />
              <TextButton onClick={() => setPartner(NO_PARTNER)}>거래처 없이 팔기</TextButton>
            </>
          )}
        </FormSection>

        <FormSection
          title="판매 품목"
          description={`단가는 품목의 기본 판매가로 채워져요${settings ? `. 부가세 ${settings.saleVatIncluded ? '포함' : '별도'} 금액이에요` : ''}`}
        >
          <SaleItemsEditor items={items} onChange={setItems} errors={errors} />
          {settings && items.length > 0 && <SaleTotal itemsTotal={itemsTotal} vatIncluded={settings.saleVatIncluded} />}
        </FormSection>

        <FormSection title="출고와 결제" description="저장하면 재고가 줄고 장비는 판매완료가 돼요">
          <div className="grid gap-4 md:grid-cols-2">
            <TextField
              label="판매일"
              required
              type="date"
              name="soldOn"
              defaultValue={today()}
              max={today()}
              error={errors.soldOn}
            />
            <TextField label="메모" name="memo" maxLength={255} placeholder="선택" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <ChoiceOption
              type="checkbox"
              label="나중에 출고할게요"
              checked={shipLater}
              onChange={(e) => setShipLater(e.target.checked)}
            />
            <ChoiceOption
              type="checkbox"
              label="돈을 바로 받았어요"
              checked={paidNow || isWalkIn}
              disabled={isWalkIn}
              onChange={(e) => setPaidNow(e.target.checked)}
            />
          </div>
          {shipLater && (
            <p className="text-sm text-slate-500">재고와 장비 상태는 판매 상세에서 출고 처리할 때 바뀌어요</p>
          )}
          {paidNow || isWalkIn ? (
            <div className="grid gap-4 md:grid-cols-2">
              <PaymentMethodFields payment={payment} hideAccount={isWalkIn} />
            </div>
          ) : (
            <p className="text-sm text-slate-500">받을 돈은 수납 화면에 나와요</p>
          )}
        </FormSection>
      </Card>
      {requestError && (
        <p role="alert" className="mt-4 text-sm text-red-500">
          {requestError}
        </p>
      )}
      <div className="mt-4 flex justify-end gap-2">
        <ButtonLink to="/sales" variant="outline">
          취소
        </ButtonLink>
        <Button type="submit" disabled={submitting}>
          저장
        </Button>
      </div>
    </form>
  );
}

function SaleTotal({ itemsTotal, vatIncluded }: { itemsTotal: number; vatIncluded: boolean }) {
  const { supplyAmount, vatAmount, totalAmount } = saleAmounts(itemsTotal, vatIncluded);
  return (
    <p role="status" className="text-right text-sm text-slate-500">
      공급가액 {formatWon(supplyAmount)} + 부가세 {formatWon(vatAmount)} ={' '}
      <span className="font-bold text-slate-950">합계 {formatWon(totalAmount)}</span>
    </p>
  );
}

const NO_PARTNER = 'NO_PARTNER';

export default SaleForm;
