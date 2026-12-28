import type { ButtonHTMLAttributes, ReactNode } from 'react';

type ButtonVariant = 'primary' | 'purple' | 'success' | 'warning' | 'secondary' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md' | 'lg';

interface GameButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode;
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-gradient-to-b from-blue-500 to-blue-600 text-white shadow-[0_4px_0_0_#1D4ED8] hover:from-blue-400 hover:to-blue-600 active:translate-y-[2px] active:shadow-[0_2px_0_0_#1D4ED8]',
  purple:
    'bg-gradient-to-b from-violet-500 to-purple-600 text-white shadow-[0_4px_0_0_#5B21B6] hover:from-violet-400 hover:to-purple-600 active:translate-y-[2px] active:shadow-[0_2px_0_0_#5B21B6]',
  success:
    'bg-gradient-to-b from-emerald-500 to-emerald-600 text-white shadow-[0_4px_0_0_#047857] hover:from-emerald-400 hover:to-emerald-600 active:translate-y-[2px] active:shadow-[0_2px_0_0_#047857]',
  warning:
    'bg-gradient-to-b from-amber-400 to-amber-500 text-slate-900 shadow-[0_4px_0_0_#B45309] hover:from-amber-300 hover:to-amber-500 active:translate-y-[2px] active:shadow-[0_2px_0_0_#B45309]',
  secondary:
    'bg-white text-slate-800 border border-slate-200 shadow-[0_3px_0_0_#CBD5E1] hover:bg-slate-50 active:translate-y-[2px] active:shadow-[0_1px_0_0_#CBD5E1]',
  ghost: 'bg-transparent text-slate-700 hover:bg-slate-100/90',
  danger:
    'bg-gradient-to-b from-rose-500 to-rose-600 text-white shadow-[0_4px_0_0_#BE123C] hover:from-rose-400 hover:to-rose-600 active:translate-y-[2px] active:shadow-[0_2px_0_0_#BE123C]',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-[40px] px-4 py-2 text-sm rounded-xl',
  md: 'min-h-[44px] px-5 py-2.5 text-sm sm:text-base rounded-2xl',
  lg: 'min-h-[50px] px-6 py-3 text-base rounded-2xl',
};

export function GameButton({
  children,
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  className = '',
  type = 'button',
  ...rest
}: GameButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-2 font-display font-semibold tracking-wide whitespace-nowrap shrink-0 transition-[transform,background-color,box-shadow] duration-150 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-400/50 disabled:opacity-50 disabled:pointer-events-none ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${
        fullWidth ? 'w-full' : ''
      } ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}
