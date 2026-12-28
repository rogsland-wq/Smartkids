import { useMemo, useState } from 'react';
import { Award, Calendar, Clock, Filter, Flame, Lock, Star, TrendingUp } from 'lucide-react';
import {
  ASSESSMENT_MODE_META,
  aggregateSubchapterScoresAcrossResults,
  buildScoreTrendSeries,
  filterAssessmentResults,
  formatDurationLabel,
} from '../core/assessmentEngine';
import { calculateOverallMastery } from '../core/learningEngine';
import {
  calculateAssessedAcademicSummary,
  getAcademicScoreBadge,
} from '../core/studentDashboardEngine';
import type {
  AssessmentMode,
  AssessmentResultRecord,
  LearningDiagnosisRecord,
  StudentProfileData,
  SubjectData,
} from '../types/app';
import { GameButton } from '../components/ui/GameButton';
import { GameCard } from '../components/ui/GameCard';
import { MasteryRing } from '../components/ui/MasteryRing';
import { ProgressBar } from '../components/ui/ProgressBar';
import { SUBJECT_THEMES } from '../components/ui/themeTokens';
import { ScoreTrendChart } from '../components/progress/ScoreTrendChart';
import { LearningDiagnosisCard } from '../components/diagnosis/LearningDiagnosisCard';

interface StudentProgressPageProps {
  student: StudentProfileData;
  subjects: SubjectData[];
  assessmentResults?: AssessmentResultRecord[];
  diagnosis?: LearningDiagnosisRecord | null;
  onRefreshDiagnosis?: () => void;
  isRefreshingDiagnosis?: boolean;
  onOpenSubject: (subjectId: string) => void;
}

export function StudentProgressPage({
  student,
  subjects,
  assessmentResults = [],
  diagnosis,
  onRefreshDiagnosis,
  isRefreshingDiagnosis = false,
  onOpenSubject,
}: StudentProgressPageProps) {
  const [filterSubject, setFilterSubject] = useState<string>('all');
  const [filterChapter, setFilterChapter] = useState<string>('all');
  const [filterSubchapter, setFilterSubchapter] = useState<string>('all');
  const [filterDate, setFilterDate] = useState<string>('all');
  const [filterMode, setFilterMode] = useState<'all' | AssessmentMode>('all');

  const overallMastery = calculateOverallMastery(subjects);
  const academic = calculateAssessedAcademicSummary(subjects);
  const maxMinutes = Math.max(...student.weeklyStudy.map((d) => d.minutes), 45);
  const totalMinutesWeek = student.weeklyStudy.reduce((sum, d) => sum + d.minutes, 0);

  // Build dropdown options from actual saved assessment_results (including multi-chapter evaluations)
  const availableChapters = useMemo(() => {
    const scoped =
      filterSubject === 'all'
        ? assessmentResults
        : assessmentResults.filter((r) => r.subjectId === filterSubject);
    const set = new Set<string>();
    for (const r of scoped) {
      if (r.chapterTitle) set.add(r.chapterTitle);
      for (const sc of r.subchapterScores) {
        if (sc.chapterTitle) set.add(sc.chapterTitle);
      }
    }
    return Array.from(set).sort();
  }, [assessmentResults, filterSubject]);

  const availableSubchapters = useMemo(() => {
    const scoped = assessmentResults.filter((r) => {
      if (filterSubject !== 'all' && r.subjectId !== filterSubject) return false;
      if (
        filterChapter !== 'all' &&
        r.chapterTitle !== filterChapter &&
        !r.subchapterScores.some((sc) => sc.chapterTitle === filterChapter)
      ) {
        return false;
      }
      return true;
    });
    const set = new Set<string>();
    for (const r of scoped) {
      if (filterChapter === 'all') {
        for (const s of r.subchapterTitles) set.add(s);
        for (const sc of r.subchapterScores) set.add(sc.subchapterTitle);
      } else {
        for (const sc of r.subchapterScores) {
          if (sc.chapterTitle === filterChapter) set.add(sc.subchapterTitle);
        }
      }
    }
    return Array.from(set).filter(Boolean).sort();
  }, [assessmentResults, filterSubject, filterChapter]);

  const filteredResults = useMemo(
    () =>
      filterAssessmentResults(assessmentResults, {
        subjectId: filterSubject,
        chapterTitle: filterChapter,
        subchapterTitle: filterSubchapter,
        dateFilter: filterDate,
        mode: filterMode,
      }),
    [assessmentResults, filterSubject, filterChapter, filterSubchapter, filterDate, filterMode]
  );

  const trendPoints = useMemo(() => buildScoreTrendSeries(filteredResults), [filteredResults]);
  const subchapterBreakdown = useMemo(
    () => aggregateSubchapterScoresAcrossResults(filteredResults),
    [filteredResults]
  );

  const latestAcademicAverage = useMemo(() => {
    if (assessmentResults.length > 0) {
      const avg = Math.round(
        assessmentResults.reduce((sum, r) => sum + r.finalScore, 0) / assessmentResults.length
      );
      const badge = getAcademicScoreBadge(avg);
      return {
        hasScores: true,
        average: avg,
        gradeLetter: badge.gradeLetter,
        subtitle: `Dari ${assessmentResults.length} sesi evaluasi tersimpan (terpisah dari Level Game)`,
      };
    }
    return {
      hasScores: academic.hasScores,
      average: academic.average,
      gradeLetter: academic.gradeLetter,
      subtitle: academic.hasScores
        ? `${academic.label} · ${academic.assessedCount} dari ${academic.totalCount} mapel sudah dinilai`
        : 'Kerjakan kuis atau ujian untuk mulai memperoleh nilai akademik.',
    };
  }, [assessmentResults, academic]);

  const gameLevel = Math.max(1, Math.floor(student.totalXp / 200) + 1);

  return (
    <div className="space-y-7 animate-pop-in">
      {/* Top Achievement Overview — Strictly Separating Academic Score vs Game Level */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <GameCard tint="blue" className="flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold text-blue-700">Penguasaan Kurikulum</p>
            <p className="font-display text-2xl font-bold text-slate-900 mt-1">
              {student.name}
            </p>
            <p className="text-xs text-slate-600 mt-1">{student.className}</p>
          </div>
          <MasteryRing percent={overallMastery} size={82} strokeWidth={8} theme="blue" />
        </GameCard>

        <GameCard tint="green" className="flex flex-col justify-between">
          <p className="text-xs font-bold text-emerald-700 flex items-center gap-1.5">
            <TrendingUp className="h-4 w-4" aria-hidden="true" />
            Nilai Akademik Rata-Rata
          </p>
          <div className="flex items-baseline gap-2.5 my-2">
            <span className="font-mono text-4xl font-bold text-slate-900 tabular-nums">
              {latestAcademicAverage.hasScores ? latestAcademicAverage.average : '—'}
            </span>
            <span className="font-display text-lg font-bold text-emerald-700">
              {latestAcademicAverage.hasScores
                ? `Predikat ${latestAcademicAverage.gradeLetter}`
                : 'Belum Ada Nilai'}
            </span>
          </div>
          <p className="text-xs text-slate-600">{latestAcademicAverage.subtitle}</p>
        </GameCard>

        <GameCard tint="yellow" className="flex flex-col justify-between">
          <p className="text-xs font-bold text-amber-800 flex items-center gap-1.5">
            <Flame className="h-4 w-4" aria-hidden="true" />
            Sistem Level Permainan
          </p>
          <div className="flex items-baseline gap-2 my-2">
            <span className="font-mono text-4xl font-bold text-slate-900 tabular-nums">
              Lv.{gameLevel}
            </span>
            <span className="text-sm font-semibold text-slate-700">
              {student.totalXp} XP · {student.totalStars} bintang
            </span>
          </div>
          <p className="text-xs text-slate-600">
            Belajar {totalMinutesWeek} menit minggu ini · Streak {student.streakDays} hari
          </p>
        </GameCard>
      </section>

      {/* Tahap 9: AI Learning Diagnosis */}
      {diagnosis && (
        <section aria-label="Diagnosis kemampuan belajar siswa">
          <LearningDiagnosisCard
            diagnosis={diagnosis}
            viewMode="student"
            onRefresh={onRefreshDiagnosis}
            isRefreshing={isRefreshingDiagnosis}
            onPracticeSubject={onOpenSubject}
          />
        </section>
      )}

      {/* Tahap 7: Score Progression Chart + Filterable Assessment History */}
      <section className="space-y-4">
        <GameCard tint="white" padding="lg" className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900 flex items-center gap-2">
                <TrendingUp className="h-5 w-5 text-blue-600" aria-hidden="true" />
                Grafik Perkembangan Nilai Akademik
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Menampilkan tren nilai berdasarkan hasil penilaian otomatis yang tersimpan aman.
              </p>
            </div>
            {(filterSubject !== 'all' ||
              filterChapter !== 'all' ||
              filterSubchapter !== 'all' ||
              filterDate !== 'all' ||
              filterMode !== 'all') && (
              <GameButton
                variant="secondary"
                size="sm"
                onClick={() => {
                  setFilterSubject('all');
                  setFilterChapter('all');
                  setFilterSubchapter('all');
                  setFilterDate('all');
                  setFilterMode('all');
                }}
              >
                Reset Filter
              </GameButton>
            )}
          </div>

          {/* 5-Dimension History Filters */}
          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 space-y-2.5">
            <p className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
              <Filter className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              Filter Riwayat Nilai (Mapel, Bab, Subbab, Tanggal & Jenis Evaluasi)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              <select
                aria-label="Filter mata pelajaran riwayat nilai"
                value={filterSubject}
                onChange={(e) => {
                  setFilterSubject(e.target.value);
                  setFilterChapter('all');
                  setFilterSubchapter('all');
                }}
                className="min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-800"
              >
                <option value="all">Semua Mata Pelajaran</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter bab riwayat nilai"
                value={filterChapter}
                onChange={(e) => {
                  setFilterChapter(e.target.value);
                  setFilterSubchapter('all');
                }}
                className="min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-800"
              >
                <option value="all">Semua Bab</option>
                {availableChapters.map((ch) => (
                  <option key={ch} value={ch}>
                    {ch}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter subbab riwayat nilai"
                value={filterSubchapter}
                onChange={(e) => setFilterSubchapter(e.target.value)}
                className="min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-800"
              >
                <option value="all">Semua Subbab</option>
                {availableSubchapters.map((sub) => (
                  <option key={sub} value={sub}>
                    {sub}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter tanggal riwayat nilai"
                value={filterDate}
                onChange={(e) => setFilterDate(e.target.value)}
                className="min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-800"
              >
                <option value="all">Semua Tanggal</option>
                <option value="today">Hari Ini</option>
                <option value="7d">7 Hari Terakhir</option>
                <option value="30d">30 Hari Terakhir</option>
              </select>

              <select
                aria-label="Filter jenis evaluasi riwayat nilai"
                value={filterMode}
                onChange={(e) => setFilterMode(e.target.value as 'all' | AssessmentMode)}
                className="min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-800"
              >
                <option value="all">Semua Jenis Evaluasi</option>
                <option value="latihan">Mode Latihan</option>
                <option value="kuis">Mode Kuis</option>
                <option value="evaluasi">Mode Evaluasi</option>
                <option value="ujian">Mode Ujian</option>
              </select>
            </div>
          </div>

          <ScoreTrendChart points={trendPoints} passingScore={75} />

          {/* Nilai per Submateri */}
          {subchapterBreakdown.length > 0 && (
            <div className="space-y-3 pt-2 border-t border-slate-100">
              <h3 className="font-display text-base font-bold text-slate-900">
                Nilai per Submateri
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {subchapterBreakdown.map((sub) => (
                  <div
                    key={`${sub.chapterTitle}-${sub.subchapterTitle}`}
                    className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold text-slate-500 truncate">
                          {sub.chapterTitle}
                        </p>
                        <p className="font-display text-sm font-bold text-slate-900 truncate">
                          {sub.subchapterTitle}
                        </p>
                      </div>
                      <span
                        className={`font-mono text-lg font-bold shrink-0 tabular-nums ${
                          sub.score >= 75 ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {sub.score}
                      </span>
                    </div>
                    <ProgressBar
                      value={sub.score}
                      theme={sub.score >= 75 ? 'green' : 'yellow'}
                      height="sm"
                    />
                    <p className="text-[11px] text-slate-600">
                      Benar {sub.correctCount} · Salah {sub.incorrectCount} · Kosong {sub.unansweredCount}
                      {sub.pendingEssayCount > 0 ? ` · ${sub.pendingEssayCount} uraian menunggu tinjauan` : ''}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Tabel/Kartu Riwayat Nilai (assessment_results) */}
          <div className="space-y-3 pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-base font-bold text-slate-900">
                Riwayat Nilai Lengkap ({filteredResults.length})
              </h3>
            </div>

            {filteredResults.length === 0 ? (
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-6 text-center space-y-1">
                <p className="font-display text-sm font-bold text-slate-700">
                  Belum ada riwayat nilai yang sesuai filter.
                </p>
                <p className="text-xs text-slate-500">
                  Coba ubah pilihan filter atau kerjakan soal latihan, kuis, evaluasi, atau ujian terlebih dahulu.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredResults.map((res) => {
                  const dateLabel = new Date(res.createdAtMs).toLocaleDateString('id-ID', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                  });
                  const statusLabel =
                    res.reviewStatus === 'pending_review'
                      ? 'Menunggu Tinjauan Orang Tua'
                      : res.reviewStatus === 'graded'
                        ? 'Dinilai Orang Tua'
                        : 'Otomatis';
                  const statusColor =
                    res.reviewStatus === 'pending_review'
                      ? 'bg-purple-50 text-purple-800 border-purple-200'
                      : res.reviewStatus === 'graded'
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : 'bg-blue-50 text-blue-800 border-blue-200';
                  return (
                    <div
                      key={res.resultId}
                      className="rounded-2xl border border-slate-200 bg-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">
                            {ASSESSMENT_MODE_META[res.mode].title}
                          </span>
                          <span className={`px-2 py-0.5 rounded-md border ${statusColor}`}>
                            {statusLabel}
                          </span>
                          <span className="text-slate-500 inline-flex items-center gap-1">
                            <Clock className="h-3 w-3" aria-hidden="true" />
                            {formatDurationLabel(res.durationSeconds)}
                          </span>
                          <span className="text-slate-500">{dateLabel}</span>
                        </div>
                        <p className="font-display font-bold text-base text-slate-900">
                          {res.subjectName} · {res.chapterTitle}
                        </p>
                        <p className="text-xs text-slate-600">
                          Soal {res.totalQuestions} · Benar {res.correctCount} · Salah {res.incorrectCount} · Kosong{' '}
                          {res.unansweredCount} · Ketepatan {res.accuracyPercent}%
                        </p>
                        {res.teacherFeedback && (
                          <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-2.5 py-1.5 mt-1">
                            Catatan Orang Tua ({res.reviewedBy || 'Orang Tua'}): {res.teacherFeedback}
                          </p>
                        )}
                      </div>

                      <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1 shrink-0 border-t sm:border-t-0 pt-2 sm:pt-0 border-slate-100">
                        <p className="font-mono text-2xl font-bold text-blue-700 tabular-nums">
                          {res.finalScore}
                        </p>
                        <p className="text-[11px] font-mono text-slate-500">
                          Bobot {res.earnedWeight}/{res.totalWeight}
                        </p>
                        <p
                          className={`text-[11px] font-bold ${
                            res.finalScore >= 75 ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {res.predicate}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </GameCard>
      </section>

      {/* Weekly Activity Visual Chart + Subject Mastery Cards */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <GameCard tint="white" padding="lg" className="lg:col-span-5 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900 flex items-center gap-2">
                <Calendar className="h-5 w-5 text-blue-600" aria-hidden="true" />
                Grafik Belajar 7 Hari
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">Durasi belajar harian (menit)</p>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-2 items-end h-48 pt-4">
            {student.weeklyStudy.map((day) => {
              const heightPercent = Math.max(18, Math.round((day.minutes / maxMinutes) * 100));
              return (
                <div key={day.day} className="flex flex-col items-center gap-2 h-full justify-end">
                  <span className="font-mono text-[11px] font-bold text-slate-600 tabular-nums">
                    {day.minutes}m
                  </span>
                  <div className="w-full max-w-[36px] flex-1 bg-slate-100 rounded-2xl flex items-end overflow-hidden p-1">
                    <div
                      className="w-full rounded-xl bg-gradient-to-t from-blue-600 to-indigo-400 transition-all duration-300"
                      style={{ height: `${heightPercent}%` }}
                    />
                  </div>
                  <span className="text-xs font-bold text-slate-700">{day.day}</span>
                </div>
              );
            })}
          </div>
        </GameCard>

        <GameCard tint="white" padding="lg" className="lg:col-span-7 space-y-4">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900">
              Rincian Penguasaan per Mata Pelajaran
            </h2>
            <p className="text-xs text-slate-600">
              Klik mata pelajaran mana pun untuk langsung berlatih dan meningkatkan penguasaan.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {subjects.map((subj) => {
              const t = SUBJECT_THEMES[subj.theme];
              const scoreBadge = getAcademicScoreBadge(subj.academicScore);
              return (
                <div
                  key={subj.id}
                  className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className={`text-xs font-bold ${t.text}`}>Level Permainan {subj.level}</p>
                      <h3 className="font-display text-base font-bold text-slate-900">{subj.name}</h3>
                    </div>
                    <div className="text-right">
                      <span className="font-mono text-lg font-bold text-slate-900 tabular-nums">
                        {scoreBadge.hasScore ? subj.academicScore : '—'}
                      </span>
                      <p className="text-[11px] font-semibold text-emerald-700">
                        {scoreBadge.hasScore ? `Nilai (${scoreBadge.gradeLetter})` : 'Belum Dinilai'}
                      </p>
                    </div>
                  </div>

                  <ProgressBar value={subj.masteryPercent} theme={subj.theme} showValue height="sm" />

                  <div className="flex items-center justify-between pt-1">
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 font-mono">
                      <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" aria-hidden="true" />
                      {subj.starsEarned}/{subj.totalStars}
                    </span>
                    <GameButton variant="secondary" size="sm" onClick={() => onOpenSubject(subj.id)}>
                      Latih
                    </GameButton>
                  </div>
                </div>
              );
            })}
          </div>
        </GameCard>
      </section>

      {/* Trophy & Badge Showcase */}
      <section aria-labelledby="lencana-heading" className="space-y-4">
        <div>
          <h2 id="lencana-heading" className="font-display text-2xl font-bold text-slate-900">
            Lemari Lencana & Piala Petualangan
          </h2>
          <p className="text-sm text-slate-600">
            Kumpulkan semua lencana hebat dengan menyelesaikan misi dan menaklukkan pulau pelajaran!
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {student.badges.map((badge) => {
            const theme = SUBJECT_THEMES[badge.theme];
            return (
              <GameCard
                key={badge.id}
                tint="white"
                padding="md"
                className={`flex items-start gap-4 ${badge.unlocked ? '' : 'opacity-65'}`}
              >
                <div
                  className={`flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl ${
                    badge.unlocked
                      ? `bg-gradient-to-br ${theme.gradientBg} text-white shadow-md`
                      : 'bg-slate-200 text-slate-500'
                  }`}
                >
                  {badge.unlocked ? (
                    <Award className="h-6 w-6" aria-hidden="true" />
                  ) : (
                    <Lock className="h-5 w-5" aria-hidden="true" />
                  )}
                </div>
                <div className="space-y-1 min-w-0">
                  <p className="text-xs font-semibold text-slate-500">
                    {badge.unlocked ? `Diraih ${badge.earnedDate}` : 'Belum Terbuka'}
                  </p>
                  <h3 className="font-display text-base font-bold text-slate-900">{badge.name}</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">{badge.description}</p>
                </div>
              </GameCard>
            );
          })}
        </div>
      </section>
    </div>
  );
}
