import type { SubjectTheme } from '../../types/app';
import { SUBJECT_THEMES } from './themeTokens';

interface MasteryRingProps {
  percent: number;
  size?: number;
  strokeWidth?: number;
  theme?: SubjectTheme;
  label?: string;
}

export function MasteryRing({
  percent,
  size = 86,
  strokeWidth = 9,
  theme = 'blue',
  label,
}: MasteryRingProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;
  const strokeColor = SUBJECT_THEMES[theme].ringStroke;

  return (
    <div className="inline-flex flex-col items-center gap-1.5">
      <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#E2E8F0"
            strokeWidth={strokeWidth}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={strokeColor}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            className="transition-[stroke-dashoffset] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
          />
        </svg>
        <span className="absolute font-mono text-base font-bold text-slate-800 tabular-nums">
          {clamped}%
        </span>
      </div>
      {label && <span className="text-xs font-medium text-slate-600">{label}</span>}
    </div>
  );
}
