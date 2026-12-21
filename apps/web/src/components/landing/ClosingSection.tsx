import ButtonLink from '@/components/ui/ButtonLink';
import { CLOSING } from '@/content/landing';

function ClosingSection() {
  return (
    <section className="border-t border-slate-200 bg-slate-950">
      <div className="mx-auto flex max-w-6xl flex-col items-start gap-6 px-6 py-14 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xl font-semibold text-white">{CLOSING.title}</p>
        <ButtonLink to="/terms" variant="outline" className="h-11 flex-none border-transparent px-5 text-[15px]">
          {CLOSING.cta}
        </ButtonLink>
      </div>
    </section>
  );
}

export default ClosingSection;
