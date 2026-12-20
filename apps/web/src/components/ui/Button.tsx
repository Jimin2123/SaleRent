import type { ComponentProps } from 'react';

import { buttonClass, type ButtonVariant } from '@/components/ui/buttonStyles';

interface ButtonProps extends ComponentProps<'button'> {
  variant?: ButtonVariant;
}

function Button({ variant = 'primary', className = '', type = 'button', ...props }: ButtonProps) {
  return <button type={type} className={buttonClass(variant, className)} {...props} />;
}

export default Button;
