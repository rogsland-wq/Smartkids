import type { SubjectTheme } from '../../types/app';

export interface ThemeStyle {
  gradientBg: string;
  softBg: string;
  border: string;
  text: string;
  barFill: string;
  ringStroke: string;
  buttonBg: string;
  shadowClass: string;
}

export const SUBJECT_THEMES: Record<SubjectTheme, ThemeStyle> = {
  blue: {
    gradientBg: 'from-blue-500 via-blue-600 to-indigo-600',
    softBg: 'bg-blue-50',
    border: 'border-blue-200',
    text: 'text-blue-700',
    barFill: 'from-blue-400 to-blue-600',
    ringStroke: '#2563EB',
    buttonBg: 'bg-blue-600 hover:bg-blue-700',
    shadowClass: 'game-surface-blue',
  },
  green: {
    gradientBg: 'from-emerald-500 via-emerald-600 to-teal-600',
    softBg: 'bg-emerald-50',
    border: 'border-emerald-200',
    text: 'text-emerald-700',
    barFill: 'from-emerald-400 to-emerald-600',
    ringStroke: '#059669',
    buttonBg: 'bg-emerald-600 hover:bg-emerald-700',
    shadowClass: 'game-surface-green',
  },
  purple: {
    gradientBg: 'from-violet-500 via-purple-600 to-indigo-600',
    softBg: 'bg-purple-50',
    border: 'border-purple-200',
    text: 'text-purple-700',
    barFill: 'from-violet-400 to-purple-600',
    ringStroke: '#7C3AED',
    buttonBg: 'bg-purple-600 hover:bg-purple-700',
    shadowClass: 'game-surface-purple',
  },
  yellow: {
    gradientBg: 'from-amber-400 via-amber-500 to-orange-500',
    softBg: 'bg-amber-50',
    border: 'border-amber-200',
    text: 'text-amber-800',
    barFill: 'from-amber-400 to-orange-500',
    ringStroke: '#D97706',
    buttonBg: 'bg-amber-500 hover:bg-amber-600',
    shadowClass: 'game-surface-yellow',
  },
  sky: {
    gradientBg: 'from-sky-500 via-cyan-500 to-blue-600',
    softBg: 'bg-sky-50',
    border: 'border-sky-200',
    text: 'text-sky-700',
    barFill: 'from-sky-400 to-cyan-600',
    ringStroke: '#0284C7',
    buttonBg: 'bg-sky-600 hover:bg-sky-700',
    shadowClass: 'game-surface-blue',
  },
  indigo: {
    gradientBg: 'from-indigo-500 via-indigo-600 to-violet-600',
    softBg: 'bg-indigo-50',
    border: 'border-indigo-200',
    text: 'text-indigo-700',
    barFill: 'from-indigo-400 to-violet-600',
    ringStroke: '#4F46E5',
    buttonBg: 'bg-indigo-600 hover:bg-indigo-700',
    shadowClass: 'game-surface-purple',
  },
};
