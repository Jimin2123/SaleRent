import LandingSection from '@/components/landing/LandingSection';
import ButtonLink from '@/components/ui/ButtonLink';
import { PRICING } from '@/content/landing';

// 플랜·가격이 정해지면 content/landing.ts의 PRICING에 항목을 더하고 여기서 표로 그린다
function PricingSection() {
  return (
    <LandingSection id="pricing" title={PRICING.title}>
      <div className="flex flex-col items-start gap-5 rounded-lg bg-slate-50 p-6 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-md text-[15px] leading-relaxed text-slate-700">{PRICING.description}</p>
        <ButtonLink to="/terms" variant="outline" className="flex-none">
          {PRICING.cta}
        </ButtonLink>
      </div>
    </LandingSection>
  );
}

export default PricingSection;
