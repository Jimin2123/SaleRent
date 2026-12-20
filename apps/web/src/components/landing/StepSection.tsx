import LandingSection from '@/components/landing/LandingSection';
import { STEPS } from '@/content/landing';

function StepSection() {
  return (
    <LandingSection id="how" title={STEPS.title}>
      <ol className="grid gap-6 md:grid-cols-3">
        {STEPS.items.map(({ title, body }, i) => (
          <li key={title} className="border-l-2 border-slate-200 pl-4">
            <span className="text-xs font-semibold text-slate-500 tabular-nums">{i + 1}단계</span>
            <p className="mt-1 text-[15px] font-semibold text-slate-950">{title}</p>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{body}</p>
          </li>
        ))}
      </ol>
    </LandingSection>
  );
}

export default StepSection;
