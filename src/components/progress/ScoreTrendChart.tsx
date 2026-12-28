import { useState } from 'react';
import type { ScoreTrendPoint } from '../../core/assessmentEngine';

interface ScoreTrendChartProps {
  points: ScoreTrendPoint[];
  passingScore?: number;
}

/**
 * Grafik perkembangan nilai responsif berbasis SVG murni (skala 0–100)
 * dengan garis referensi KKM dan tooltip interaktif saat di-hover/klik.
 */
export function ScoreTrendChart({ points, passingScore = 75 }: ScoreTrendChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (points.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center space-y-1.5">
        <p className="font-display text-sm font-bold text-slate-700">
          Belum ada data grafik perkembangan nilai.
        </p>
        <p className="text-xs text-slate-500">
          Selesaikan kuis, evaluasi, atau ujian untuk melihat tren kenaikan nilaimu di sini.
        </p>
      </div>
    );
  }

  const width = 620;
  const height = 220;
  const padLeft = 40;
  const padRight = 22;
  const padTop = 24;
  const padBottom = 38;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;

  const yForScore = (score: number) =>
    padTop + chartH - (Math.max(0, Math.min(100, score)) / 100) * chartH;

  const xForIndex = (idx: number) => {
    if (points.length === 1) return padLeft + chartW / 2;
    return padLeft + (idx / (points.length - 1)) * chartW;
  };

  const coords = points.map((pt, idx) => ({
    x: xForIndex(idx),
    y: yForScore(pt.score),
    pt,
  }));

  const linePath = coords
    .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(' ');

  const areaPath =
    coords.length > 1
      ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(padTop + chartH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padTop + chartH).toFixed(1)} Z`
      : '';

  const kkmY = yForScore(passingScore);
  const activeCoord = hoveredIdx !== null ? coords[hoveredIdx] : coords[coords.length - 1];

  return (
    <div className="space-y-3">
      {/* Live Summary Caption */}
      {activeCoord && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-blue-50/70 border border-blue-100 px-3.5 py-2 text-xs">
          <div className="font-semibold text-slate-700">
            <span className="font-bold text-blue-800">{activeCoord.pt.subjectName}</span> ·{' '}
            {activeCoord.pt.modeTitle} · {activeCoord.pt.fullDate}
          </div>
          <div className="flex items-center gap-2 font-mono font-bold">
            <span className="text-blue-700 tabular-nums">Nilai {activeCoord.pt.score}</span>
            {activeCoord.pt.reviewStatus === 'pending_review' && (
              <span className="font-sans text-[11px] font-bold text-purple-700">
                (Menunggu rubrik guru)
              </span>
            )}
          </div>
        </div>
      )}

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full min-w-[300px] h-auto block"
          role="img"
          aria-label={`Grafik perkembangan nilai dari ${points.length} sesi penilaian`}
        >
          <defs>
            <linearGradient id="skaScoreAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2563EB" stopOpacity="0.24" />
              <stop offset="100%" stopColor="#2563EB" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {/* Horizontal Grid Lines */}
          {[0, 25, 50, 75, 100].map((tick) => {
            const y = yForScore(tick);
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="#E2E8F0"
                  strokeWidth="1"
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  fontSize="11"
                  fontWeight="600"
                  fill="#64748B"
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {/* KKM Threshold Dashed Line */}
          <line
            x1={padLeft}
            y1={kkmY}
            x2={width - padRight}
            y2={kkmY}
            stroke="#10B981"
            strokeWidth="1.5"
            strokeDasharray="5 4"
          />
          <text
            x={width - padRight}
            y={Math.max(14, kkmY - 5)}
            textAnchor="end"
            fontSize="10"
            fontWeight="700"
            fill="#047857"
          >
            KKM {passingScore}
          </text>

          {/* Area Fill */}
          {areaPath && <path d={areaPath} fill="url(#skaScoreAreaGrad)" />}

          {/* Trend Line */}
          {coords.length > 1 && (
            <path
              d={linePath}
              fill="none"
              stroke="#2563EB"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Data Points */}
          {coords.map((c, idx) => {
            const isSelected = hoveredIdx === idx || (hoveredIdx === null && idx === coords.length - 1);
            const dotColor = c.pt.score >= passingScore ? '#2563EB' : '#D97706';
            return (
              <g
                key={c.pt.id}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                onClick={() => setHoveredIdx(idx)}
                className="cursor-pointer"
              >
                <circle
                  cx={c.x}
                  cy={c.y}
                  r={isSelected ? 10 : 7}
                  fill={dotColor}
                  fillOpacity="0.16"
                />
                <circle
                  cx={c.x}
                  cy={c.y}
                  r={isSelected ? 6 : 4.5}
                  fill="#FFFFFF"
                  stroke={dotColor}
                  strokeWidth="2.5"
                />
                <text
                  x={c.x}
                  y={Math.max(14, c.y - 11)}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="700"
                  fill={isSelected ? '#1E3A8A' : '#334155'}
                >
                  {c.pt.score}
                </text>
                <text
                  x={c.x}
                  y={height - 14}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="600"
                  fill="#64748B"
                >
                  {c.pt.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
