import { useState } from 'react';
import { MASTERY_CATEGORY_META } from '../../core/diagnosisEngine';
import type { AbilityTrendPoint, DiagnosisThresholdValues } from '../../types/app';

interface AbilityTrendChartProps {
  points: AbilityTrendPoint[];
  thresholds: DiagnosisThresholdValues;
}

/**
 * Grafik perkembangan kemampuan akademik berbasis SVG murni (0–100)
 * dengan zona ambang batas guru (Sudah Dikuasai, Perlu Ditingkatkan, Belum Dikuasai).
 */
export function AbilityTrendChart({ points, thresholds }: AbilityTrendChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (points.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center space-y-1">
        <p className="font-display text-sm font-bold text-slate-700">
          Belum ada data grafik perkembangan kemampuan.
        </p>
        <p className="text-xs text-slate-500">
          Grafik akan terbentuk otomatis setelah kuis, evaluasi, atau ujian selesai dikerjakan.
        </p>
      </div>
    );
  }

  const width = 620;
  const height = 220;
  const padLeft = 40;
  const padRight = 22;
  const padTop = 22;
  const padBottom = 36;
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

  const masteredY = yForScore(thresholds.masteredMin);
  const developingY = yForScore(thresholds.developingMin);
  const bottomY = yForScore(0);

  const activeCoord = hoveredIdx !== null ? coords[hoveredIdx] : coords[coords.length - 1];
  const activeMeta = activeCoord ? MASTERY_CATEGORY_META[activeCoord.pt.category] : null;

  return (
    <div className="space-y-3">
      {activeCoord && activeMeta && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2 text-xs">
          <div className="font-semibold text-slate-700 min-w-0">
            <span className="font-bold text-slate-900">{activeCoord.pt.subjectName}</span> ·{' '}
            {activeCoord.pt.modeTitle} · {activeCoord.pt.fullDate}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="font-mono font-bold text-slate-900 tabular-nums">
              Skor {activeCoord.pt.score}
            </span>
            <span
              className={`text-[11px] font-bold px-2 py-0.5 rounded-md border ${activeMeta.badgeClass}`}
            >
              {activeMeta.shortLabel}
            </span>
          </div>
        </div>
      )}

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full min-w-[290px] h-auto block"
          role="img"
          aria-label={`Grafik perkembangan kemampuan dari ${points.length} evaluasi`}
        >
          {/* Mastery Threshold Zones */}
          <rect
            x={padLeft}
            y={padTop}
            width={chartW}
            height={Math.max(0, masteredY - padTop)}
            fill="#10B981"
            fillOpacity="0.09"
          />
          <rect
            x={padLeft}
            y={masteredY}
            width={chartW}
            height={Math.max(0, developingY - masteredY)}
            fill="#F59E0B"
            fillOpacity="0.09"
          />
          <rect
            x={padLeft}
            y={developingY}
            width={chartW}
            height={Math.max(0, bottomY - developingY)}
            fill="#F43F5E"
            fillOpacity="0.07"
          />

          {/* Grid ticks */}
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

          {/* Threshold reference lines */}
          <line
            x1={padLeft}
            y1={masteredY}
            x2={width - padRight}
            y2={masteredY}
            stroke="#059669"
            strokeWidth="1.25"
            strokeDasharray="5 4"
          />
          <text
            x={width - padRight - 2}
            y={Math.max(13, masteredY - 4)}
            textAnchor="end"
            fontSize="9.5"
            fontWeight="700"
            fill="#047857"
          >
            Dikuasai ≥ {thresholds.masteredMin}
          </text>

          <line
            x1={padLeft}
            y1={developingY}
            x2={width - padRight}
            y2={developingY}
            stroke="#D97706"
            strokeWidth="1.25"
            strokeDasharray="5 4"
          />
          <text
            x={width - padRight - 2}
            y={Math.max(13, developingY - 4)}
            textAnchor="end"
            fontSize="9.5"
            fontWeight="700"
            fill="#B45309"
          >
            Ditingkatkan ≥ {thresholds.developingMin}
          </text>

          {/* Trend Line */}
          {coords.length > 1 && (
            <path
              d={linePath}
              fill="none"
              stroke="#1E293B"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Data Points */}
          {coords.map((c, idx) => {
            const isSelected = hoveredIdx === idx || (hoveredIdx === null && idx === coords.length - 1);
            const dotColor = MASTERY_CATEGORY_META[c.pt.category].colorHex;
            return (
              <g
                key={c.pt.id}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                onClick={() => setHoveredIdx(idx)}
                className="cursor-pointer"
              >
                <circle cx={c.x} cy={c.y} r={isSelected ? 10 : 7} fill={dotColor} fillOpacity="0.18" />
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
                  y={Math.max(13, c.y - 10)}
                  textAnchor="middle"
                  fontSize="10.5"
                  fontWeight="700"
                  fill="#0F172A"
                >
                  {c.pt.score}
                </text>
                <text
                  x={c.x}
                  y={height - 13}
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
