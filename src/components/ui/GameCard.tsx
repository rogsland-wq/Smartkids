import type { HTMLAttributes, ReactNode } from 'react';

interface GameCardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  tint?: 'white' | 'blue' | 'purple' | 'green' | 'yellow' | 'sky';
  padding?: 'none' | 'sm' | 'md' | 'lg';
  interactive?: boolean;
}

const TINT_MAP = {
  white: 'bg-white border-slate-200/80',
  blue: 'bg-gradient-to-br from-blue-50/90 via-white to-indigo-50/70 border-blue-200/70',
  purple: 'bg-gradient-to-br from-purple-50/90 via-white to-violet-50/70 border-purple-200/70',
  green: 'bg-gradient-to-br from-emerald-50/90 via-white to-teal-50/70 border-emerald-200/70',
  yellow: 'bg-gradient-to-br from-amber-50/90 via-white to-yellow-50/70 border-amber-200/80',
  sky: 'bg-gradient-to-br from-sky-50/90 via-white to-blue-50/70 border-sky-200/70',
};

const PAD_MAP = {
  none: 'p-0',
  sm: 'p-4',
  md: 'p-5 sm:p-6',
  lg: 'p-6 sm:p-8',
};

export function GameCard({
  children,
  tint = 'white',
  padding = 'md',
  interactive = false,
  className = '',
  ...rest
}: GameCardProps) {
  return (
    <div
      className={`rounded-3xl border game-surface ${TINT_MAP[tint]} ${PAD_MAP[padding]} ${
        interactive
          ? 'transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-1'
          : ''
      } ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
}
