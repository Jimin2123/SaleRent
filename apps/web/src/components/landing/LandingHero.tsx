import { Link } from 'react-router';

import ProductPreview from '@/components/landing/ProductPreview';
import ButtonLink from '@/components/ui/ButtonLink';
import { HERO } from '@/content/landing';

function LandingHero() {
  return (
    <section className="mx-auto grid max-w-6xl items-center gap-12 px-6 pt-14 pb-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:pt-20 lg:pb-24">
      <div>
        <p className="text-sm font-semibold text-indigo-600">{HERO.eyebrow}</p>
        <h1 className="mt-4 text-[32px] leading-[1.25] font-bold tracking-tight text-slate-950 sm:text-[42px] sm:whitespace-pre-line">
          {HERO.title}
        </h1>
        <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600 sm:text-[17px]">{HERO.description}</p>

        <div className="mt-8 flex flex-wrap gap-3">
          <ButtonLink to="/terms" className="h-11 px-5 text-[15px]">
            {HERO.primaryCta}
          </ButtonLink>
          <a
            href="#features"
            className="inline-flex h-11 items-center px-2 text-[15px] font-medium text-slate-700 underline-offset-4 hover:text-slate-950 hover:underline"
          >
            {HERO.secondaryCta}
          </a>
        </div>

        {/* state.from이 있으면 헤더가 로그인 모달을 연다 */}
        <p className="mt-8 border-t border-slate-200 pt-4 text-sm text-slate-500">
          {HERO.staffNote}{' '}
          <Link to="/" state={{ from: '/' }} className="font-medium text-indigo-600 hover:underline">
            {HERO.loginLink}
          </Link>
        </p>
      </div>

      <ProductPreview />
    </section>
  );
}

export default LandingHero;
