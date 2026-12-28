import type { SubjectTheme } from '../../types/app';
import { SUBJECT_THEMES } from './themeTokens';

interface ProgressBarProps {
  value: number;
  max?: number;
  theme?: SubjectTheme;
  label?: string;
  showValue?: boolean;
  height?: 'sm' | 'md' | 'lg';
}

const HEIGHT_CLASS = {
  sm: 'h-2.5',
  md: 'h-3.5',
  lg: 'h-4.5',
};

export function ProgressBar({
  value,
  max = 100,
  theme = 'blue',
  label,
  showValue = false,
  height = 'md',
}: ProgressBarProps) {
  const safeMax = max <= 0 ? 100 : max;
  const percent = Math.max(0, Math.min(100, Math.round((value / safeMax) * 100)));
  const fill = SUBJECT_THEMES[theme].barFill;

  return (
    <div className="w-full">
      {(label || showValue) && (
        <div className="mb-1.5 flex items-center justify-between gap-2 text-xs sm:text-sm">
          {label && <span className="font-medium text-slate-600">{label}</span>}
          {showValue && (
            <span className="font-mono font-semibold text-slate-800 tabular-nums">{percent}%</span>
          )}
        </div>
      )}
      <div
        role="progressbar"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label ?? 'Progres pembelajaran'}
        className={`w-full overflow-hidden rounded-full bg-slate-200/80 ${HEIGHT_CLASS[height]}`}
      >
        <div
          className={`h-full rounded-full bg-gradient-to-r ${fill} transition-[width] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]`}
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}
