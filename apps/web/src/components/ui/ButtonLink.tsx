import { Link, type LinkProps } from 'react-router';

import { buttonClass, type ButtonVariant } from '@/components/ui/buttonStyles';

interface ButtonLinkProps extends LinkProps {
  variant?: ButtonVariant;
}

// 버튼 모양의 페이지 이동 링크
function ButtonLink({ variant = 'primary', className = '', ...props }: ButtonLinkProps) {
  return <Link className={buttonClass(variant, className)} {...props} />;
}

export default ButtonLink;
