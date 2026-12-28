import { useState } from 'react';
import { BarChart3, TrendingUp } from 'lucide-react';
import type { TeacherComparisonBar, TeacherTrendPoint } from '../../core/dashboardAnalytics';
import { GameCard } from '../ui/GameCard';

interface TeacherAnalyticsChartsProps {
  studentComparisons: TeacherComparisonBar[];
  classComparisons: TeacherComparisonBar[];
  subjectComparisons: TeacherComparisonBar[];
  progressTrend: TeacherTrendPoint[];
  passingScore?: number;
}

export function TeacherAnalyticsCharts({
  studentComparisons,
  classComparisons,
  subjectComparisons,
  progressTrend,
  passingScore = 75,
}: TeacherAnalyticsChartsProps) {
  const [compareMode, setCompareMode] = useState<'student' | 'class' | 'subject'>('student');

  const activeBars =
    compareMode === 'student'
      ? studentComparisons
      : compareMode === 'class'
        ? classComparisons
        : subjectComparisons;

  const width = 520;
  const height = 210;
  const padX = 36;
  const padTop = 20;
  const padBottom = 34;
  const chartW = width - padX * 2;
  const chartH = height - padTop - padBottom;

  const getY = (score: number) => padTop + chartH - (Math.max(0, Math.min(100, score)) / 100) * chartH;
  const getX = (idx: number, total: number) =>
    total <= 1 ? padX + chartW / 2 : padX + (idx / (total - 1)) * chartW;

  const linePoints = progressTrend
    .map((pt, idx) => `${getX(idx, progressTrend.length)},${getY(pt.averageScore)}`)
    .join(' ');
  const areaPoints =
    progressTrend.length > 0
      ? `${getX(0, progressTrend.length)},${padTop + chartH} ${linePoints} ${getX(progressTrend.length - 1, progressTrend.length)},${padTop + chartH}`
      : '';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Perbandingan Perkembangan */}
      <GameCard tint="white" padding="lg" className="lg:col-span-7 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
              <BarChart3 className="h-5 w-5 text-purple-600" aria-hidden="true" />
              Perbandingan Perkembangan
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Bandingkan rata-rata nilai antar siswa, kelas, atau mata pelajaran
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Mode perbandingan nilai">
            {(
              [
                { id: 'student', label: 'Antar Siswa' },
                { id: 'class', label: 'Antar Kelas' },
                { id: 'subject', label: 'Antar Mapel' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setCompareMode(opt.id)}
                aria-pressed={compareMode === opt.id}
                className={`min-h-[34px] px-3 py-1 rounded-xl text-xs font-bold transition-colors whitespace-nowrap ${
                  compareMode === opt.id
                    ? 'bg-purple-600 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-purple-50'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {activeBars.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center text-xs text-slate-600">
            Belum ada data nilai yang sesuai filter untuk dibandingkan.
          </div>
        ) : (
          <div className="space-y-3">
            {activeBars.map((bar) => {
              const passed = bar.score >= passingScore;
              return (
                <div key={bar.id} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <span className="font-display font-bold text-slate-900 truncate">{bar.label}</span>
                      <span className="text-slate-500 ml-2">{bar.sublabel}</span>
                    </div>
                    <span
                      className={`font-mono font-bold tabular-nums shrink-0 ${
                        passed ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {bar.score}
                    </span>
                  </div>
                  <div className="relative h-3 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        bar.score >= 88
                          ? 'bg-emerald-500'
                          : bar.score >= passingScore
                            ? 'bg-purple-500'
                            : 'bg-amber-500'
                      }`}
                      style={{ width: `${Math.max(4, Math.min(100, bar.score))}%` }}
                    />
                    <div
                      className="absolute top-0 bottom-0 w-0.5 bg-slate-400/70"
                      style={{ left: `${passingScore}%` }}
                      title={`KKM ${passingScore}`}
                    />
                  </div>
                </div>
              );
            })}
            <p className="text-[11px] text-slate-500 pt-1">
              Garis vertikal menandakan batas KKM ({passingScore}).
            </p>
          </div>
        )}
      </GameCard>

      {/* Tren Perkembangan Kelas */}
      <GameCard tint="white" padding="lg" className="lg:col-span-5 space-y-4">
        <div>
          <h3 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
            <TrendingUp className="h-5 w-5 text-blue-600" aria-hidden="true" />
            Tren Rata-Rata Kelas
          </h3>
          <p className="text-xs text-slate-600 mt-0.5">
            Perkembangan rata-rata hasil evaluasi sesuai periode & filter aktif
          </p>
        </div>

        {progressTrend.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center text-xs text-slate-600">
            Belum ada riwayat evaluasi pada rentang filter ini.
          </div>
        ) : (
          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${width} ${height}`}
              className="w-full min-w-[300px] h-auto"
              role="img"
              aria-label={`Tren perkembangan nilai kelas sebanyak ${progressTrend.length} titik waktu`}
            >
              <defs>
                <linearGradient id="teacherTrendFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#7c3aed" stopOpacity="0.24" />
                  <stop offset="100%" stopColor="#7c3aed" stopOpacity="0.02" />
                </linearGradient>
              </defs>

              {[0, 25, 50, 75, 100].map((val) => {
                const y = getY(val);
                return (
                  <g key={val}>
                    <line
                      x1={padX}
                      y1={y}
                      x2={width - padX}
                      y2={y}
                      stroke={val === passingScore ? '#7c3aed' : '#e2e8f0'}
                      strokeDasharray={val === passingScore ? '5 4' : undefined}
                      strokeWidth={val === passingScore ? 1.5 : 1}
                    />
                    <text x={padX - 8} y={y + 4} textAnchor="end" fontSize="10" fill="#64748b">
                      {val}
                    </text>
                  </g>
                );
              })}

              {progressTrend.length > 1 && (
                <>
                  <polygon points={areaPoints} fill="url(#teacherTrendFill)" />
                  <polyline
                    fill="none"
                    stroke="#7c3aed"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={linePoints}
                  />
                </>
              )}

              {progressTrend.map((pt, idx) => {
                const cx = getX(idx, progressTrend.length);
                const cy = getY(pt.averageScore);
                return (
                  <g key={`${pt.label}-${idx}`}>
                    <circle
                      cx={cx}
                      cy={cy}
                      r="5"
                      fill="#ffffff"
                      stroke={pt.averageScore >= passingScore ? '#7c3aed' : '#d97706'}
                      strokeWidth="3"
                    />
                    <text
                      x={cx}
                      y={cy - 10}
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="700"
                      fill="#0f172a"
                    >
                      {pt.averageScore}
                    </text>
                    <text x={cx} y={height - 10} textAnchor="middle" fontSize="9.5" fill="#475569">
                      {pt.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        )}
      </GameCard>
    </div>
  );
}
