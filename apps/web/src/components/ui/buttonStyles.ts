// Button(버튼)과 ButtonLink(링크)가 같은 모양을 쓰도록 클래스를 한곳에 둔다
const BASE =
  'inline-flex h-10 items-center justify-center rounded-md px-4 py-2 text-sm font-medium whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50';

const VARIANTS = {
  primary: 'bg-indigo-500 text-white hover:bg-indigo-500/90',
  outline: 'border border-slate-200 bg-white text-slate-950 hover:bg-slate-100 hover:text-slate-900',
};

export type ButtonVariant = keyof typeof VARIANTS;

export function buttonClass(variant: ButtonVariant = 'primary', className = '') {
  return `${BASE} ${VARIANTS[variant]} ${className}`;
}
