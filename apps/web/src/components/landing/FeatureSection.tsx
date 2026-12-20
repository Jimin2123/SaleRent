import LandingSection from '@/components/landing/LandingSection';
import { FEATURES } from '@/content/landing';

function FeatureSection() {
  return (
    <LandingSection id="features" title={FEATURES.title} description={FEATURES.description}>
      <dl className="grid gap-x-10 sm:grid-cols-2">
        {FEATURES.items.map(({ title, body }) => (
          <div key={title} className="border-t border-slate-200 py-5 first:border-t-0 sm:nth-2:border-t-0">
            <dt className="text-[15px] font-semibold text-slate-950">{title}</dt>
            <dd className="mt-1.5 text-sm leading-relaxed text-slate-600">{body}</dd>
          </div>
        ))}
      </dl>
    </LandingSection>
  );
}

export default FeatureSection;
