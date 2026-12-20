function Footer() {
  return (
    <footer className="hidden h-8.5 flex-none items-center justify-center gap-3 border-t border-slate-200 px-7 text-xs text-slate-500 sm:flex">
      <span>© 2026 SaleRent</span>
      <span>·</span>
      <a href="#" className="hover:text-slate-950">
        이용약관
      </a>
      <span>·</span>
      <a href="#" className="hover:text-slate-950">
        개인정보처리방침
      </a>
      <span>·</span>
      <a href="#" className="hover:text-slate-950">
        고객센터
      </a>
    </footer>
  );
}

export default Footer;
