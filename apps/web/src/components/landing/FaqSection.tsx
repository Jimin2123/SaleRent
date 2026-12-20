import LandingSection from '@/components/landing/LandingSection';
import { FAQ } from '@/content/landing';

function FaqSection() {
  return (
    <LandingSection id="faq" title={FAQ.title}>
      <div className="divide-y divide-slate-200 border-y border-slate-200">
        {FAQ.items.map(({ question, answer }) => (
          <details key={question} className="group py-4">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[15px] font-medium text-slate-950 [&::-webkit-details-marker]:hidden">
              {question}
              <svg
                viewBox="0 0 24 24"
                className="size-4 flex-none text-slate-500 transition-transform group-open:rotate-180"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
            </summary>
            <p className="mt-2 pr-8 text-sm leading-relaxed text-slate-600">{answer}</p>
          </details>
        ))}
      </div>
    </LandingSection>
  );
}

export default FaqSection;
