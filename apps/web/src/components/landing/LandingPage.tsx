import ClosingSection from '@/components/landing/ClosingSection';
import FaqSection from '@/components/landing/FaqSection';
import FeatureSection from '@/components/landing/FeatureSection';
import LandingHero from '@/components/landing/LandingHero';
import PricingSection from '@/components/landing/PricingSection';
import StepSection from '@/components/landing/StepSection';

// 비로그인 메인. 섹션 순서는 여기서, 각 섹션 문구는 content/landing.ts에서 바꾼다
function LandingPage() {
  return (
    <div className="bg-white break-keep">
      <LandingHero />
      <FeatureSection />
      <StepSection />
      <PricingSection />
      <FaqSection />
      <ClosingSection />
    </div>
  );
}

export default LandingPage;
