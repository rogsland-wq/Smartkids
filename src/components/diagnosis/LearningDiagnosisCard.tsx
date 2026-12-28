import {
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  Compass,
  HelpCircle,
  Minus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react';
import { DIFFICULTY_LABELS } from '../../core/assessmentEngine';
import { ERROR_PATTERN_META, MASTERY_CATEGORY_META } from '../../core/diagnosisEngine';
import type { LearningDiagnosisRecord } from '../../types/app';
import { GameButton } from '../ui/GameButton';
import { GameCard } from '../ui/GameCard';
import { MasteryRing } from '../ui/MasteryRing';
import { ProgressBar } from '../ui/ProgressBar';
import { AbilityTrendChart } from './AbilityTrendChart';

interface LearningDiagnosisCardProps {
  diagnosis: LearningDiagnosisRecord;
  viewMode: 'student' | 'parent' | 'teacher';
  onRefresh?: () => void;
  isRefreshing?: boolean;
  onPracticeSubject?: (subjectId: string) => void;
}

function TrendIndicator({ trend }: { trend: 'up' | 'stable' | 'down' | 'new' }) {
  if (trend === 'up') {
    return (
      <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-emerald-700">
        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
        Naik
      </span>
    );
  }
  if (trend === 'down') {
    return (
      <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-rose-700">
        <ArrowDownRight className="h-3.5 w-3.5" aria-hidden="true" />
        Turun
      </span>
    );
  }
  if (trend === 'stable') {
    return (
      <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-slate-600">
        <Minus className="h-3.5 w-3.5" aria-hidden="true" />
        Stabil
      </span>
    );
  }
  return <span className="text-[11px] font-semibold text-slate-500">Baru</span>;
}

export function LearningDiagnosisCard({
  diagnosis,
  viewMode,
  onRefresh,
  isRefreshing = false,
  onPracticeSubject,
}: LearningDiagnosisCardProps) {
  const overallMeta = MASTERY_CATEGORY_META[diagnosis.overallCategory];
  const masteredCount = diagnosis.submaterialDiagnoses.filter((s) => s.category === 'mastered').length;
  const developingCount = diagnosis.submaterialDiagnoses.filter(
    (s) => s.category === 'needs_improvement'
  ).length;
  const notMasteredCount = diagnosis.submaterialDiagnoses.filter(
    (s) => s.category === 'not_mastered'
  ).length;
  const insufficientCount = diagnosis.submaterialDiagnoses.filter(
    (s) => s.category === 'insufficient_data'
  ).length;

  const updatedLabel = diagnosis.updatedAtMs
    ? new Date(diagnosis.updatedAtMs).toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : 'Hari ini';

  const ringTheme =
    diagnosis.overallCategory === 'mastered'
      ? 'green'
      : diagnosis.overallCategory === 'needs_improvement'
        ? 'yellow'
        : diagnosis.overallCategory === 'not_mastered'
          ? 'purple'
          : 'blue';

  const headingTitle =
    viewMode === 'student'
      ? 'Diagnosis Kemampuan Belajarku'
      : viewMode === 'parent'
        ? `Diagnosis Kemampuan Belajar ${diagnosis.studentName}`
        : `Analisis Diagnosis · ${diagnosis.studentName} (${diagnosis.classCode})`;

  const headingSubtitle =
    viewMode === 'student'
      ? 'Membantumu menemukan materi yang sudah jago dan langkah latihan berikutnya.'
      : viewMode === 'parent'
        ? 'Ringkasan kekuatan belajar ananda, pola kesalahan, dan panduan pendampingan di rumah.'
        : 'Analisis berbasis data evaluasi, ambang batas guru, dan pemisahan temuan vs dugaan.';

  return (
    <GameCard tint="white" padding="lg" className="space-y-6">
      {/* Header + Overall Mastery Score (0-100) */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-5 pb-5 border-b border-slate-100">
        <div className="flex items-start gap-4 min-w-0">
          <MasteryRing
            percent={diagnosis.sufficientData ? diagnosis.overallScore : 0}
            size={76}
            strokeWidth={7}
            theme={ringTheme}
          />
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold ${overallMeta.badgeClass}`}
              >
                {diagnosis.overallCategory === 'mastered' ? (
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                ) : diagnosis.overallCategory === 'insufficient_data' ? (
                  <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Target className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {viewMode === 'student' ? overallMeta.studentLabel : overallMeta.label}
              </span>
              <span className="text-[11px] font-mono text-slate-500">
                {diagnosis.totalAssessmentsAnalyzed} sesi · {diagnosis.totalQuestionsAnalyzed} soal
              </span>
            </div>

            <h3 className="font-display text-xl font-bold text-slate-900 leading-snug">
              {headingTitle}
            </h3>
            <p className="text-xs sm:text-sm text-slate-600">{headingSubtitle}</p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row md:flex-col items-start sm:items-center md:items-end gap-2 shrink-0">
          <div className="text-left sm:text-right">
            <p className="font-mono text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums leading-none">
              {diagnosis.sufficientData ? `${diagnosis.overallScore}` : '—'}
              <span className="text-sm font-semibold text-slate-400"> / 100</span>
            </p>
            <p className="text-[11px] text-slate-500 mt-1">Diperbarui {updatedLabel}</p>
          </div>
          {onRefresh && (
            <GameButton
              variant="secondary"
              size="sm"
              onClick={onRefresh}
              disabled={isRefreshing}
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              {isRefreshing ? 'Memperbarui...' : 'Perbarui Diagnosis'}
            </GameButton>
          )}
        </div>
      </div>

      {/* Narrative Summary + Active Teacher Threshold Legend */}
      <div className="rounded-2xl bg-blue-50/70 border border-blue-200/70 p-4 space-y-2.5">
        <div className="flex items-start gap-2.5">
          <Sparkles className="h-5 w-5 text-blue-600 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1 min-w-0">
            <p className="text-xs font-bold text-blue-800">Ringkasan Analisis Belajar</p>
            <p className="text-sm text-slate-800 leading-relaxed font-medium">
              {diagnosis.narrativeSummary}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-2 border-t border-blue-200/60 text-[11px] font-semibold text-slate-600">
          <span className="text-emerald-700">
            Sudah Dikuasai: {diagnosis.thresholds.masteredMin}–100
          </span>
          <span className="text-amber-700">
            Perlu Ditingkatkan: {diagnosis.thresholds.developingMin}–
            {diagnosis.thresholds.masteredMin - 1}
          </span>
          <span className="text-rose-700">
            Belum Dikuasai: 0–{diagnosis.thresholds.developingMin - 1}
          </span>
          <span className="text-slate-600">
            Minimal data: {diagnosis.thresholds.minQuestionsRequired} soal
          </span>
        </div>
      </div>

      {/* 3 Category Mastery Counters (+ Neutral Insufficient Data Counter) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-emerald-50/80 border border-emerald-200/80 p-3.5">
          <p className="text-[11px] font-bold text-emerald-800">Sudah Dikuasai</p>
          <p className="font-mono text-2xl font-bold text-emerald-900 tabular-nums mt-1">
            {masteredCount}
          </p>
          <p className="text-[11px] text-emerald-700/90 mt-0.5">submateri mantap</p>
        </div>
        <div className="rounded-2xl bg-amber-50/80 border border-amber-200/80 p-3.5">
          <p className="text-[11px] font-bold text-amber-800">Perlu Ditingkatkan</p>
          <p className="font-mono text-2xl font-bold text-amber-900 tabular-nums mt-1">
            {developingCount}
          </p>
          <p className="text-[11px] text-amber-700/90 mt-0.5">butuh latihan ulang</p>
        </div>
        <div className="rounded-2xl bg-rose-50/80 border border-rose-200/80 p-3.5">
          <p className="text-[11px] font-bold text-rose-800">Belum Dikuasai</p>
          <p className="font-mono text-2xl font-bold text-rose-900 tabular-nums mt-1">
            {notMasteredCount}
          </p>
          <p className="text-[11px] text-rose-700/90 mt-0.5">ulang materi dasar</p>
        </div>
        <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5">
          <p className="text-[11px] font-bold text-slate-700">Data Belum Memadai</p>
          <p className="font-mono text-2xl font-bold text-slate-900 tabular-nums mt-1">
            {insufficientCount}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            &lt; {diagnosis.thresholds.minQuestionsRequired} soal latihan
          </p>
        </div>
      </div>

      {/* Ability Progression Chart */}
      <div className="space-y-2.5 pt-2 border-t border-slate-100">
        <h4 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
          <TrendingUp className="h-4 w-4 text-blue-600" aria-hidden="true" />
          Grafik Perkembangan Kemampuan
        </h4>
        <AbilityTrendChart points={diagnosis.trendPoints} thresholds={diagnosis.thresholds} />
      </div>

      {/* Submaterial Mastery Breakdown */}
      {diagnosis.submaterialDiagnoses.length > 0 && (
        <div className="space-y-3 pt-2 border-t border-slate-100">
          <h4 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-indigo-600" aria-hidden="true" />
            Penguasaan per Submateri ({diagnosis.submaterialDiagnoses.length})
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {diagnosis.submaterialDiagnoses.map((sub) => {
              const meta = MASTERY_CATEGORY_META[sub.category];
              return (
                <div
                  key={`${sub.subjectId}-${sub.chapterTitle}-${sub.subchapterTitle}`}
                  className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold text-slate-500 truncate">
                        {sub.subjectName} · {sub.chapterTitle}
                      </p>
                      <h5 className="font-display text-sm font-bold text-slate-900 truncate">
                        {sub.subchapterTitle}
                      </h5>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="font-mono text-lg font-bold text-slate-900 tabular-nums">
                        {sub.score}
                      </span>
                      <div className="mt-0.5">
                        <TrendIndicator trend={sub.trend} />
                      </div>
                    </div>
                  </div>

                  <ProgressBar value={sub.score} theme={meta.barTheme} height="sm" />

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className={`px-2 py-0.5 rounded-md border font-bold ${meta.badgeClass}`}>
                      {meta.shortLabel}
                    </span>
                    <span className="text-slate-600 font-mono">
                      {sub.totalQuestions} soal · {sub.attemptsCount} sesi
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Explicit Evidence Distinction: Data-Backed vs Suspected Hypotheses */}
      {(diagnosis.dataBackedFindings.length > 0 || diagnosis.suspectedHypotheses.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
          <div className="rounded-2xl bg-emerald-50/60 border border-emerald-200 p-4 space-y-2.5">
            <h4 className="font-display text-sm font-bold text-emerald-900 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
              Kesimpulan Didukung Data ({diagnosis.dataBackedFindings.length})
            </h4>
            {diagnosis.dataBackedFindings.length === 0 ? (
              <p className="text-xs text-slate-600">
                Belum ada kesimpulan yang memenuhi batas minimal data latihan.
              </p>
            ) : (
              <ul className="space-y-1.5 text-xs text-slate-800 leading-relaxed">
                {diagnosis.dataBackedFindings.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-emerald-600 shrink-0" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-2xl bg-amber-50/60 border border-dashed border-amber-300 p-4 space-y-2.5">
            <h4 className="font-display text-sm font-bold text-amber-900 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" aria-hidden="true" />
              Dugaan — Perlu Diperiksa ({diagnosis.suspectedHypotheses.length})
            </h4>
            {diagnosis.suspectedHypotheses.length === 0 ? (
              <p className="text-xs text-slate-600">
                Tidak ada dugaan awal yang belum terverifikasi saat ini.
              </p>
            ) : (
              <ul className="space-y-1.5 text-xs text-slate-800 leading-relaxed">
                {diagnosis.suspectedHypotheses.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-amber-500 shrink-0" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* 5 Error Pattern Analysis */}
      {diagnosis.errorPatterns.length > 0 && (
        <div className="space-y-3 pt-2 border-t border-slate-100">
          <h4 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
            <ClipboardList className="h-4 w-4 text-purple-600" aria-hidden="true" />
            Analisis Pola Kesalahan
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {diagnosis.errorPatterns.map((pat) => {
              const meta = ERROR_PATTERN_META[pat.type];
              const isDataBacked = pat.evidenceLevel === 'data_backed';
              return (
                <div
                  key={pat.type}
                  className={`rounded-2xl p-3.5 border space-y-2 ${
                    isDataBacked
                      ? 'bg-white border-purple-200'
                      : 'bg-slate-50/70 border-dashed border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h5 className="font-display text-sm font-bold text-slate-900">{pat.label}</h5>
                      <span
                        className={`inline-block mt-1 px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                          isDataBacked
                            ? 'bg-purple-50 text-purple-800 border-purple-200'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}
                      >
                        {isDataBacked ? 'Didukung Data' : 'Dugaan Awal'}
                      </span>
                    </div>
                    <span className="font-mono text-sm font-bold text-slate-900 tabular-nums shrink-0">
                      {pat.count}× ({pat.percentage}%)
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {viewMode === 'student' ? meta.studentHint : pat.summary}
                  </p>
                  {viewMode !== 'student' && (
                    <p className="text-[11px] font-medium text-purple-800 bg-purple-50/70 rounded-lg px-2.5 py-1.5">
                      Tindak lanjut: {meta.parentTeacherHint}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Actionable Recommendations */}
      {diagnosis.recommendations.length > 0 && (
        <div className="space-y-3 pt-2 border-t border-slate-100">
          <h4 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
            <Compass className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            Rekomendasi Belajar Berikutnya
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {diagnosis.recommendations.map((rec) => {
              const priorityBadge =
                rec.priority === 'high'
                  ? 'bg-rose-50 text-rose-800 border-rose-200'
                  : rec.priority === 'medium'
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : 'bg-blue-50 text-blue-800 border-blue-200';
              const priorityLabel =
                rec.priority === 'high'
                  ? 'Prioritas Utama'
                  : rec.priority === 'medium'
                    ? 'Latihan Penguatan'
                    : 'Langkah Lanjutan';
              return (
                <div
                  key={rec.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span
                        className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${priorityBadge}`}
                      >
                        {priorityLabel}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-500">
                        {rec.evidenceLevel === 'data_backed' ? 'Didukung data' : 'Perlu cek data'}
                      </span>
                    </div>

                    <h5 className="font-display text-sm sm:text-base font-bold text-slate-900">
                      {rec.reviewMaterialTitle}
                    </h5>
                    <p className="text-xs text-slate-600 leading-relaxed">{rec.practiceFocus}</p>

                    <div className="grid grid-cols-2 gap-2 text-[11px] bg-slate-50 rounded-xl p-2.5 border border-slate-100">
                      <div>
                        <span className="text-slate-500 block">Tingkat Kesulitan</span>
                        <span className="font-bold text-slate-800">
                          {DIFFICULTY_LABELS[rec.difficulty]}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Jumlah Soal Disarankan</span>
                        <span className="font-mono font-bold text-slate-800">
                          {rec.questionCount} soal
                        </span>
                      </div>
                    </div>

                    <p className="text-xs font-semibold text-emerald-800">
                      Target berikutnya: {rec.nextTarget}
                    </p>
                  </div>

                  {viewMode === 'student' && onPracticeSubject && (
                    <GameButton
                      variant={rec.priority === 'high' ? 'primary' : 'secondary'}
                      size="sm"
                      fullWidth
                      onClick={() => onPracticeSubject(rec.subjectId)}
                    >
                      Mulai Latihan {rec.subjectName}
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </GameButton>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </GameCard>
  );
}
