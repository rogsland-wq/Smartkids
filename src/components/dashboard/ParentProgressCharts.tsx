import { Clock, TrendingUp } from 'lucide-react';
import type { ParentProgressTrendPoint } from '../../core/dashboardAnalytics';
import { formatDurationFriendly } from '../../core/dashboardAnalytics';
import type { WeeklyStudyDay } from '../../types/app';
import { GameCard } from '../ui/GameCard';

interface ParentProgressChartsProps {
  childName: string;
  progressTrend: ParentProgressTrendPoint[];
  weeklyStudyDays: WeeklyStudyDay[];
  dailyLimitMinutes: number;
  totalStudyMinutesWeek: number;
  averageDailyMinutes: number;
}

export function ParentProgressCharts({
  childName,
  progressTrend,
  weeklyStudyDays,
  dailyLimitMinutes,
  totalStudyMinutesWeek,
  averageDailyMinutes,
}: ParentProgressChartsProps) {
  const width = 560;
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
    .map((pt, idx) => `${getX(idx, progressTrend.length)},${getY(pt.score)}`)
    .join(' ');

  const areaPoints =
    progressTrend.length > 0
      ? `${getX(0, progressTrend.length)},${padTop + chartH} ${linePoints} ${getX(progressTrend.length - 1, progressTrend.length)},${padTop + chartH}`
      : '';

  const maxMinutes = Math.max(
    dailyLimitMinutes,
    ...weeklyStudyDays.map((d) => d.minutes),
    30
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
      {/* Grafik Perkembangan Nilai */}
      <GameCard tint="white" padding="lg" className="lg:col-span-7 h-full flex flex-col justify-between space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-xl font-bold text-slate-900 flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-emerald-600" aria-hidden="true" />
              Grafik Perkembangan Nilai
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Perubahan nilai {childName} dari setiap kuis, evaluasi, dan ujian
            </p>
          </div>
          {progressTrend.length >= 2 && (
            <div className="text-right">
              <p className="text-[11px] font-semibold text-slate-500">Nilai Terbaru</p>
              <p className="font-mono text-lg font-bold text-emerald-700 tabular-nums">
                {progressTrend[progressTrend.length - 1].score}
              </p>
            </div>
          )}
        </div>

        {progressTrend.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center space-y-1.5">
            <p className="font-display text-sm font-bold text-slate-800">
              Belum Ada Grafik Perkembangan
            </p>
            <p className="text-xs text-slate-600 max-w-md mx-auto">
              Grafik akan tampil otomatis setelah {childName} menyelesaikan kuis atau evaluasi pertama.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="w-full overflow-x-auto">
              <svg
                viewBox={`0 0 ${width} ${height}`}
                className="w-full min-w-[340px] h-auto"
                role="img"
                aria-label={`Grafik perkembangan nilai ${childName} sebanyak ${progressTrend.length} kali penilaian`}
              >
                <defs>
                  <linearGradient id="parentScoreArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#10b981" stopOpacity="0.28" />
                    <stop offset="100%" stopColor="#10b981" stopOpacity="0.02" />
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
                        stroke={val === 75 ? '#10b981' : '#e2e8f0'}
                        strokeDasharray={val === 75 ? '5 4' : undefined}
                        strokeWidth={val === 75 ? 1.5 : 1}
                      />
                      <text
                        x={padX - 8}
                        y={y + 4}
                        textAnchor="end"
                        fontSize="10"
                        fill={val === 75 ? '#047857' : '#64748b'}
                        fontWeight={val === 75 ? '700' : '500'}
                      >
                        {val}
                      </text>
                    </g>
                  );
                })}

                {progressTrend.length > 1 && (
                  <>
                    <polygon points={areaPoints} fill="url(#parentScoreArea)" />
                    <polyline
                      fill="none"
                      stroke="#059669"
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={linePoints}
                    />
                  </>
                )}

                {progressTrend.map((pt, idx) => {
                  const cx = getX(idx, progressTrend.length);
                  const cy = getY(pt.score);
                  return (
                    <g key={pt.id}>
                      <circle
                        cx={cx}
                        cy={cy}
                        r="5.5"
                        fill="#ffffff"
                        stroke={pt.score >= 75 ? '#059669' : '#d97706'}
                        strokeWidth="3"
                      />
                      <text
                        x={cx}
                        y={cy - 10}
                        textAnchor="middle"
                        fontSize="10.5"
                        fontWeight="700"
                        fill="#0f172a"
                      >
                        {pt.score}
                      </text>
                      <text
                        x={cx}
                        y={height - 10}
                        textAnchor="middle"
                        fontSize="10"
                        fill="#475569"
                      >
                        {pt.label}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
            <p className="text-[11px] text-slate-500">
              Garis putus-putus hijau menandakan nilai target baik (75).
            </p>
          </div>
        )}
      </GameCard>

      {/* Grafik Durasi Belajar Mingguan */}
      <GameCard tint="white" padding="lg" className="lg:col-span-5 h-full flex flex-col justify-between space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="font-display text-xl font-bold text-slate-900 flex items-center gap-2">
              <Clock className="h-5 w-5 text-blue-600" aria-hidden="true" />
              Durasi Belajar Minggu Ini
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Total: <strong className="text-slate-900">{formatDurationFriendly(totalStudyMinutesWeek)}</strong> ·
              Rata-rata <strong className="text-slate-900">{averageDailyMinutes} mnt/hari aktif</strong>
            </p>
          </div>
        </div>

        <div className="pt-2">
          <div className="grid grid-cols-7 gap-2 items-end h-44 px-1">
            {weeklyStudyDays.map((dayItem) => {
              const barPct = maxMinutes > 0 ? Math.round((dayItem.minutes / maxMinutes) * 100) : 0;
              const overLimit = dayItem.minutes > dailyLimitMinutes;
              return (
                <div key={dayItem.day} className="flex flex-col items-center gap-1.5 h-full justify-end">
                  <span className="font-mono text-[11px] font-bold text-slate-700 tabular-nums">
                    {dayItem.minutes > 0 ? `${dayItem.minutes}m` : '-'}
                  </span>
                  <div className="w-full max-w-[36px] h-28 rounded-xl bg-slate-100 flex items-end overflow-hidden p-0.5">
                    <div
                      className={`w-full rounded-lg transition-all duration-300 ${
                        dayItem.minutes === 0
                          ? 'bg-slate-200 h-1'
                          : overLimit
                            ? 'bg-amber-500'
                            : 'bg-blue-500'
                      }`}
                      style={{
                        height: dayItem.minutes === 0 ? '4px' : `${Math.max(12, barPct)}%`,
                      }}
                    />
                  </div>
                  <span className="text-xs font-semibold text-slate-600">{dayItem.day}</span>
                </div>
              );
            })}
          </div>
          <p className="text-[11px] text-slate-500 mt-3">
            Batas waktu layar yang diatur: <strong className="text-slate-700">{dailyLimitMinutes} menit/hari</strong>.
          </p>
        </div>
      </GameCard>
    </div>
  );
}
