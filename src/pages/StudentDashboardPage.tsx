import {
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  Compass,
  Flame,
  Gamepad2,
  GraduationCap,
  Play,
  Rocket,
  Sparkles,
  Star,
  Target,
  Trophy,
} from 'lucide-react';
import { calculateOverallMastery, getLevelProgress } from '../core/learningEngine';
import {
  calculateAssessedAcademicSummary,
  getAcademicScoreBadge,
  getContinueLearningTarget,
  getNextMaterialRecommendation,
  hasStudentStartedLearning,
  sortDailyMissions,
} from '../core/studentDashboardEngine';
import { GENERATED_ASSETS, getAvatarById } from '../demo/assets';
import type {
  AppPage,
  ClassAnnouncement,
  LearningDiagnosisRecord,
  LearningMission,
  RecentActivity,
  StudentProfileData,
  SubjectData,
} from '../types/app';
import { MASTERY_CATEGORY_META } from '../core/diagnosisEngine';
import { GameButton } from '../components/ui/GameButton';
import { GameCard } from '../components/ui/GameCard';
import { GameImage } from '../components/ui/GameImage';
import { MasteryRing } from '../components/ui/MasteryRing';
import { ProgressBar } from '../components/ui/ProgressBar';
import { SubjectArt } from '../components/ui/SubjectArt';
import { SUBJECT_THEMES } from '../components/ui/themeTokens';

interface StudentDashboardPageProps {
  student: StudentProfileData;
  subjects: SubjectData[];
  missions: LearningMission[];
  classMissions?: ClassAnnouncement[];
  activities: RecentActivity[];
  diagnosis?: LearningDiagnosisRecord | null;
  isLoading?: boolean;
  onNavigate: (page: AppPage) => void;
  onOpenSubject: (subjectId: string) => void;
  onOpenChapterMaterial: (subjectId: string, chapterId: string) => void;
  onOpenChapterQuiz: (subjectId: string, chapterId: string) => void;
  onClaimMission: (missionId: string) => void;
}

export function StudentDashboardPage({
  student,
  subjects,
  missions,
  classMissions = [],
  activities,
  diagnosis,
  isLoading = false,
  onNavigate,
  onOpenSubject,
  onOpenChapterMaterial,
  onOpenChapterQuiz,
  onClaimMission,
}: StudentDashboardPageProps) {
  const avatar = getAvatarById(student.avatarId);
  const levelInfo = getLevelProgress(student.totalXp);
  const overallMastery = calculateOverallMastery(subjects);
  const academicSummary = calculateAssessedAcademicSummary(subjects);
  const hasStarted = hasStudentStartedLearning(student, subjects, activities);
  const continueTarget = getContinueLearningTarget(subjects, activities);
  const nextRecommendation = getNextMaterialRecommendation(
    subjects,
    activities,
    student.grade,
    continueTarget
      ? { subjectId: continueTarget.subject.id, chapterId: continueTarget.chapter.id }
      : null
  );
  const sortedMissions = sortDailyMissions(missions);
  const dailyMissionsCount = sortedMissions.filter((m) => m.type === 'Harian').length;
  const completedMissionsCount = sortedMissions.filter((m) => m.claimed).length;

  const startFirstAdventure = () => {
    if (nextRecommendation) {
      onOpenChapterMaterial(nextRecommendation.subject.id, nextRecommendation.chapter.id);
      return;
    }
    const firstSubject = subjects[0];
    if (firstSubject && firstSubject.chapters[0]) {
      onOpenChapterMaterial(firstSubject.id, firstSubject.chapters[0].id);
    } else {
      onNavigate('learning-world');
    }
  };

  return (
    <div className="space-y-6 sm:space-y-8 animate-pop-in">
      {/* 1 & 2. WELCOME SECTION + AVATAR + INFORMASI KELAS */}
      <section
        aria-label="Sambutan dan ringkasan petualangan siswa"
        className="rounded-3xl bg-gradient-to-br from-blue-600 via-indigo-600 to-purple-700 p-5 sm:p-7 text-white game-surface-blue relative overflow-hidden"
      >
        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-center">
          {/* Avatar + Welcome Identity + Class Info */}
          <div className="lg:col-span-7 flex flex-col sm:flex-row items-start sm:items-center gap-4 sm:gap-5">
            <button
              type="button"
              onClick={() => onNavigate('profile')}
              aria-label="Buka profil dan ganti avatar karakter 3D"
              className="relative shrink-0 h-20 w-20 sm:h-28 sm:w-28 rounded-3xl overflow-hidden border-4 border-white/90 shadow-xl transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300"
            >
              <GameImage
                src={avatar.imageUrl}
                alt={`Avatar karakter 3D ${student.name}`}
                className="h-full w-full object-cover"
              />
            </button>

            <div className="space-y-2 min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs sm:text-sm text-blue-100 font-semibold">
                <span className="inline-flex items-center gap-1.5 text-amber-200">
                  <GraduationCap className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {student.className}
                </span>
                <span aria-hidden="true">·</span>
                <span className="truncate">{student.schoolName}</span>
              </div>

              <h2 className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-white leading-tight">
                Halo, {student.name}!
              </h2>

              <p className="text-xs sm:text-sm text-blue-100/95 line-clamp-2">{student.motto}</p>

              {/* Game Explorer Level & XP Bar */}
              <div className="max-w-md space-y-1.5 pt-1">
                <div className="flex items-center justify-between text-xs sm:text-sm font-semibold text-blue-100">
                  <span className="inline-flex items-center gap-1.5">
                    <Gamepad2 className="h-4 w-4 text-amber-300 shrink-0" aria-hidden="true" />
                    Level Permainan {levelInfo.level}
                  </span>
                  <span className="font-mono tabular-nums">
                    {levelInfo.currentLevelXp} / {levelInfo.nextLevelXp} XP
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-valuenow={levelInfo.percent}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="Progres XP level permainan"
                  className="h-3 w-full rounded-full bg-white/25 overflow-hidden"
                >
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-amber-300 to-yellow-400 transition-[width] duration-300"
                    style={{ width: `${Math.max(hasStarted ? 6 : 0, levelInfo.percent)}%` }}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-2">
                <GameButton
                  variant="warning"
                  size="md"
                  onClick={() =>
                    continueTarget
                      ? continueTarget.actionType === 'quiz'
                        ? onOpenChapterQuiz(continueTarget.subject.id, continueTarget.chapter.id)
                        : onOpenChapterMaterial(continueTarget.subject.id, continueTarget.chapter.id)
                      : startFirstAdventure()
                  }
                >
                  <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                  {continueTarget ? 'Lanjutkan Belajar' : 'Mulai Belajar'}
                </GameButton>
                <button
                  type="button"
                  onClick={() => onNavigate('learning-world')}
                  className="min-h-[44px] px-4 py-2 rounded-2xl bg-white/15 hover:bg-white/25 text-white font-display font-semibold text-sm transition-colors whitespace-nowrap"
                >
                  Peta Dunia Belajar
                </button>
              </div>
            </div>
          </div>

          {/* Separated Quick Summary: Academic Result vs Game Progression */}
          <div className="lg:col-span-5 grid grid-cols-2 gap-3">
            <div className="rounded-2xl bg-white/15 backdrop-blur-sm p-3.5 sm:p-4 flex flex-col justify-between">
              <span className="text-[11px] sm:text-xs font-semibold text-emerald-200">
                Hasil Akademik
              </span>
              <div className="mt-1.5 flex items-baseline gap-1.5">
                <span className="font-mono text-2xl sm:text-3xl font-bold tabular-nums text-white">
                  {academicSummary.hasScores ? academicSummary.average : '—'}
                </span>
                {academicSummary.hasScores && (
                  <span className="font-display text-base sm:text-lg font-bold text-amber-300">
                    ({academicSummary.gradeLetter})
                  </span>
                )}
              </div>
              <span className="mt-1 text-[11px] sm:text-xs text-blue-100">
                {academicSummary.hasScores
                  ? `${academicSummary.label} · ${academicSummary.assessedCount}/${academicSummary.totalCount} mapel`
                  : 'Belum Ada Nilai'}
              </span>
            </div>

            <div className="rounded-2xl bg-white/15 backdrop-blur-sm p-3.5 sm:p-4 flex flex-col justify-between">
              <span className="text-[11px] sm:text-xs font-semibold text-blue-100">
                Penguasaan Materi
              </span>
              <div className="mt-1.5 flex items-baseline gap-1">
                <span className="font-mono text-2xl sm:text-3xl font-bold tabular-nums text-white">
                  {overallMastery}%
                </span>
              </div>
              <span className="mt-1 text-[11px] sm:text-xs text-blue-100">
                Dari {subjects.length} mata pelajaran
              </span>
            </div>

            <div className="rounded-2xl bg-white/15 backdrop-blur-sm p-3.5 flex items-center gap-3">
              <span className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-xl bg-amber-400/25 text-amber-300 shrink-0">
                <Star className="h-5 w-5 fill-amber-300" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="font-mono text-lg sm:text-xl font-bold tabular-nums leading-none">
                  {student.totalStars}
                </p>
                <p className="text-[11px] sm:text-xs text-blue-100 mt-1">Bintang Diraih</p>
              </div>
            </div>

            <div className="rounded-2xl bg-white/15 backdrop-blur-sm p-3.5 flex items-center gap-3">
              <span className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-xl bg-emerald-400/25 text-emerald-200 shrink-0">
                <Flame className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="font-mono text-lg sm:text-xl font-bold tabular-nums leading-none whitespace-nowrap">
                  {student.streakDays} Hari
                </p>
                <p className="text-[11px] sm:text-xs text-blue-100 mt-1">Streak Belajar</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* LOADING STATE SAAT MEMUAT DATA FIRESTORE */}
      {isLoading && (
        <GameCard tint="white" padding="md" className="flex items-center gap-3">
          <Sparkles className="h-5 w-5 text-blue-600 shrink-0" aria-hidden="true" />
          <p className="text-sm font-medium text-slate-700">
            Menyinkronkan progres belajarmu dari Cloud Firestore...
          </p>
        </GameCard>
      )}

      {/* EMPTY STATE MENARIK KETIKA SISWA BELUM MEMILIKI AKTIVITAS BELAJAR */}
      {!isLoading && !hasStarted && (
        <section
          aria-label="Ajakan memulai petualangan belajar pertama"
          className="rounded-3xl bg-gradient-to-br from-amber-50 via-white to-sky-50 border-2 border-amber-200/80 p-5 sm:p-7 shadow-[0_12px_28px_-14px_rgba(37,99,235,0.2)]"
        >
          <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
            <div className="md:col-span-3 flex justify-center">
              <div className="relative h-36 w-36 sm:h-40 sm:w-40 rounded-3xl overflow-hidden border-4 border-white shadow-lg">
                <GameImage
                  src={GENERATED_ASSETS.avatarRobotBuddy}
                  alt="Maskot pendamping belajar Smart Kids Academy"
                  className="h-full w-full object-cover"
                />
              </div>
            </div>

            <div className="md:col-span-9 space-y-3 text-center md:text-left">
              <p className="text-xs sm:text-sm font-bold text-amber-700 inline-flex items-center gap-1.5">
                <Rocket className="h-4 w-4 shrink-0" aria-hidden="true" />
                Langkah Pertama Petualanganmu · {student.className}
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
                Selamat Datang, {student.nickname}! Yuk Mulai Petualangan Belajarmu!
              </h2>
              <p className="text-sm sm:text-base text-slate-600 max-w-2xl leading-relaxed">
                Kamu belum memiliki aktivitas belajar hari ini. Pilih satu pulau pelajaran di peta dunia atau langsung mulai materi pertamamu untuk mengumpulkan bintang, menaikkan level permainan, dan meraih nilai akademik pertamamu!
              </p>
              <div className="flex flex-wrap items-center justify-center md:justify-start gap-3 pt-1">
                <GameButton variant="primary" size="md" onClick={startFirstAdventure}>
                  <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                  Mulai Materi Pertamamu
                </GameButton>
                <GameButton variant="purple" size="md" onClick={() => onNavigate('edu-games')}>
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  Main Game Edukasi
                </GameButton>
                <GameButton variant="secondary" size="md" onClick={() => onNavigate('study-schedule')}>
                  <Clock className="h-4 w-4" aria-hidden="true" />
                  Jadwal Belajar
                </GameButton>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 8 & 10. CONTINUE LEARNING + REKOMENDASI MATERI BERIKUTNYA */}
      <section aria-label="Lanjutkan belajar dan rekomendasi materi berikutnya" className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* 8. Continue Learning */}
        <GameCard tint="blue" padding="md" className="lg:col-span-6 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-[0_3px_0_0_#1D4ED8] shrink-0">
                  <Play className="h-5 w-5 fill-current" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900">
                    Continue Learning
                  </h2>
                  <p className="text-xs text-slate-600">Lanjutkan tepat dari sesi terakhirmu</p>
                </div>
              </div>
            </div>

            {continueTarget ? (
              <div className="rounded-2xl bg-white border border-blue-200/80 p-4 flex flex-col sm:flex-row gap-4 items-start sm:items-center">
                <div className="w-full sm:w-28 h-24 rounded-xl overflow-hidden shrink-0">
                  <SubjectArt
                    subjectId={continueTarget.subject.id}
                    title={continueTarget.subject.name}
                    className="h-24 w-full"
                  />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <p className={`text-xs font-bold ${SUBJECT_THEMES[continueTarget.subject.theme].text}`}>
                    {continueTarget.subject.name} · Bab {continueTarget.chapter.number} · Level {continueTarget.subject.level}
                  </p>
                  <h3 className="font-display text-base sm:text-lg font-bold text-slate-900 leading-snug">
                    {continueTarget.chapter.title}
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed">{continueTarget.statusNote}</p>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl bg-white/90 border border-dashed border-blue-300 p-4 space-y-1.5">
                <h3 className="font-display text-base font-bold text-slate-900">
                  Belum ada pelajaran yang sedang berjalan
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Begitu kamu membuka materi atau menyelesaikan kuis pertama, tombol Lanjutkan Belajar akan otomatis membawamu kembali ke titik terakhirmu di perangkat mana pun.
                </p>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {continueTarget ? (
              <>
                <GameButton
                  variant="primary"
                  size="sm"
                  onClick={() =>
                    continueTarget.actionType === 'quiz'
                      ? onOpenChapterQuiz(continueTarget.subject.id, continueTarget.chapter.id)
                      : onOpenChapterMaterial(continueTarget.subject.id, continueTarget.chapter.id)
                  }
                >
                  <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                  {continueTarget.ctaLabel}
                </GameButton>
                <GameButton
                  variant="secondary"
                  size="sm"
                  onClick={() => onOpenSubject(continueTarget.subject.id)}
                >
                  Lihat Semua Bab
                </GameButton>
              </>
            ) : (
              <GameButton variant="primary" size="sm" onClick={startFirstAdventure}>
                <Rocket className="h-4 w-4" aria-hidden="true" />
                Mulai Sesi Pertama
              </GameButton>
            )}
          </div>
        </GameCard>

        {/* 10. Rekomendasi Materi Berikutnya */}
        <GameCard tint="purple" padding="md" className="lg:col-span-6 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-purple-600 text-white shadow-[0_3px_0_0_#5B21B6] shrink-0">
                  <Sparkles className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900">
                    Rekomendasi Materi Berikutnya
                  </h2>
                  <p className="text-xs text-slate-600">
                    Dipilih otomatis sesuai Kelas {student.grade} SD & penguasaanmu
                  </p>
                </div>
              </div>
            </div>

            {nextRecommendation && (
              <div className="rounded-2xl bg-white border border-purple-200/80 p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
                  <span className="text-purple-700">
                    {nextRecommendation.priorityLabel} · {nextRecommendation.subject.name}
                  </span>
                  <span className="inline-flex items-center gap-1 text-slate-500 font-mono">
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    {nextRecommendation.estimatedMinutes} menit
                  </span>
                </div>
                <h3 className="font-display text-base sm:text-lg font-bold text-slate-900 leading-snug">
                  Bab {nextRecommendation.chapter.number}: {nextRecommendation.chapter.title}
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  {nextRecommendation.reason}
                </p>
              </div>
            )}
          </div>

          {nextRecommendation && (
            <div className="flex flex-wrap items-center gap-2.5">
              <GameButton
                variant="purple"
                size="sm"
                onClick={() =>
                  onOpenChapterMaterial(
                    nextRecommendation.subject.id,
                    nextRecommendation.chapter.id
                  )
                }
              >
                <BookOpen className="h-4 w-4" aria-hidden="true" />
                Pelajari Materi
              </GameButton>
              <GameButton
                variant="secondary"
                size="sm"
                onClick={() =>
                  onOpenChapterQuiz(
                    nextRecommendation.subject.id,
                    nextRecommendation.chapter.id
                  )
                }
              >
                <Trophy className="h-4 w-4" aria-hidden="true" />
                Coba Kuis Bab
              </GameButton>
            </div>
          )}
        </GameCard>
      </section>

      {/* TAHAP 9: RINGKASAN AI LEARNING DIAGNOSIS RAMAH ANAK */}
      {diagnosis && (
        <section aria-label="Ringkasan diagnosis kemampuan belajarmu">
          <GameCard tint="white" padding="md" className="border-2 border-indigo-100">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold text-indigo-700 inline-flex items-center gap-1.5">
                    <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
                    Diagnosis Belajar Pintar
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-md border text-[11px] font-bold ${
                      MASTERY_CATEGORY_META[diagnosis.overallCategory].badgeClass
                    }`}
                  >
                    {MASTERY_CATEGORY_META[diagnosis.overallCategory].studentLabel}
                  </span>
                </div>
                <p className="text-sm text-slate-800 leading-relaxed max-w-3xl">
                  {diagnosis.narrativeSummary}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                {diagnosis.recommendations[0] && (
                  <GameButton
                    variant="primary"
                    size="sm"
                    onClick={() => onOpenSubject(diagnosis.recommendations[0].subjectId)}
                  >
                    Latih {diagnosis.recommendations[0].subjectName}
                  </GameButton>
                )}
                <GameButton
                  variant="secondary"
                  size="sm"
                  onClick={() => onNavigate('student-progress')}
                >
                  Lihat Diagnosis Lengkap
                </GameButton>
              </div>
            </div>
          </GameCard>
        </section>
      )}

      {/* 3 & 5. LEVEL PERMAINAN & PERSENTASE PENGUASAAN MATERI (TERPISAH DARI NILAI AKADEMIK) */}
      <section aria-labelledby="game-level-heading" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <p className="text-xs font-bold text-blue-700 inline-flex items-center gap-1.5">
              <Gamepad2 className="h-4 w-4" aria-hidden="true" />
              Tahapan Permainan & Penguasaan
            </p>
            <h2 id="game-level-heading" className="font-display text-xl sm:text-2xl font-bold text-slate-900 mt-0.5">
              Level Permainan & Penguasaan Materi
            </h2>
            <p className="text-xs sm:text-sm text-slate-600">
              Level menunjukkan tahapan petualangan belajarmu di setiap mata pelajaran (terpisah dari hasil nilai akademik).
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5">
          {subjects.map((subject) => {
            const theme = SUBJECT_THEMES[subject.theme];
            const completedChapters = subject.chapters.filter((c) => c.status === 'completed').length;
            return (
              <GameCard
                key={subject.id}
                tint="white"
                padding="none"
                interactive
                className="overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <div className="relative h-32 sm:h-36 w-full overflow-hidden">
                    <SubjectArt subjectId={subject.id} title={subject.name} className="h-32 sm:h-36 w-full" />
                  </div>

                  <div className="p-4 sm:p-5 space-y-3.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className={`text-xs font-bold ${theme.text}`}>
                          Level Permainan {subject.level} · {subject.islandName}
                        </p>
                        <h3 className="font-display text-lg sm:text-xl font-bold text-slate-900 mt-0.5">
                          {subject.name}
                        </h3>
                      </div>
                      <MasteryRing percent={subject.masteryPercent} size={56} strokeWidth={6} theme={subject.theme} />
                    </div>

                    <div className="flex items-center justify-between text-xs text-slate-600">
                      <span className="font-mono font-semibold tabular-nums text-slate-700">
                        {subject.xp} XP · {completedChapters}/{subject.chapters.length} Bab
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono font-bold text-amber-600 tabular-nums">
                        <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" aria-hidden="true" />
                        {subject.starsEarned}/{subject.totalStars}
                      </span>
                    </div>

                    <ProgressBar
                      value={subject.masteryPercent}
                      theme={subject.theme}
                      label="Penguasaan Materi"
                      showValue
                      height="sm"
                    />
                  </div>
                </div>

                <div className="px-4 sm:px-5 pb-4 sm:pb-5">
                  <GameButton
                    variant={
                      subject.theme === 'green'
                        ? 'success'
                        : subject.theme === 'purple'
                          ? 'purple'
                          : subject.theme === 'yellow'
                            ? 'warning'
                            : 'primary'
                    }
                    size="sm"
                    fullWidth
                    onClick={() => onOpenSubject(subject.id)}
                  >
                    <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                    Masuk ke {subject.name}
                  </GameButton>
                </div>
              </GameCard>
            );
          })}
        </div>
      </section>

      {/* 4. NILAI AKADEMIK SETIAP MATA PELAJARAN (SECARA EKSPLISIT TERPISAH DARI LEVEL PERMAINAN) */}
      <section aria-labelledby="academic-report-heading" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <p className="text-xs font-bold text-emerald-700 inline-flex items-center gap-1.5">
              <Award className="h-4 w-4" aria-hidden="true" />
              Evaluasi Hasil Belajar (Terpisah dari Level Permainan)
            </p>
            <h2 id="academic-report-heading" className="font-display text-xl sm:text-2xl font-bold text-slate-900 mt-0.5">
              Nilai Akademik Setiap Mata Pelajaran
            </h2>
            <p className="text-xs sm:text-sm text-slate-600">
              Nilai menunjukkan hasil evaluasi akademik dari kuis yang kamu kerjakan, bukan level permainan.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('student-progress')}
            className="inline-flex items-center gap-1.5 text-sm font-bold text-emerald-700 hover:text-emerald-900 whitespace-nowrap self-start sm:self-auto"
          >
            Lihat Rapor Lengkap
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <GameCard tint="green" padding="md" className="space-y-5">
          {/* Academic Summary Strip */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-emerald-200/80">
            <div className="flex items-center gap-3.5">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-[0_3px_0_0_#047857] shrink-0">
                <GraduationCap className="h-6 w-6" aria-hidden="true" />
              </span>
              <div>
                <p className="text-xs font-bold text-emerald-800">
                  Rata-Rata Nilai Akademik · {student.className}
                </p>
                <div className="flex flex-wrap items-baseline gap-2 mt-0.5">
                  <span className="font-mono text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums">
                    {academicSummary.hasScores ? academicSummary.average : 'Belum Ada Nilai'}
                  </span>
                  {academicSummary.hasScores && (
                    <span className="font-display text-base font-bold text-emerald-700">
                      Predikat {academicSummary.gradeLetter} · {academicSummary.label}
                    </span>
                  )}
                </div>
              </div>
            </div>
            <p className="text-xs sm:text-sm font-medium text-emerald-900/80">
              {academicSummary.hasScores
                ? `${academicSummary.assessedCount} dari ${academicSummary.totalCount} mata pelajaran sudah memiliki nilai kuis`
                : 'Kerjakan kuis di salah satu mata pelajaran untuk mendapatkan nilai akademik pertamamu'}
            </p>
          </div>

          {/* Per-Subject Academic Score Cards (No HTML Tables!) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {subjects.map((subject) => {
              const scoreBadge = getAcademicScoreBadge(subject.academicScore);
              const firstActiveChapter =
                subject.chapters.find((c) => c.status === 'active') ?? subject.chapters[0];
              return (
                <div
                  key={`academic-${subject.id}`}
                  className="rounded-2xl bg-white border border-emerald-200/70 p-4 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-display text-base font-bold text-slate-900 truncate">
                        {subject.name}
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">{scoreBadge.label}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-mono text-2xl font-bold text-slate-900 tabular-nums leading-none">
                        {scoreBadge.hasScore ? subject.academicScore : '—'}
                      </p>
                      <p className="text-[11px] font-bold text-emerald-700 mt-1">
                        {scoreBadge.hasScore ? `Predikat ${scoreBadge.gradeLetter}` : 'Belum Dinilai'}
                      </p>
                    </div>
                  </div>

                  <ProgressBar
                    value={scoreBadge.hasScore ? subject.academicScore : 0}
                    theme="green"
                    height="sm"
                  />

                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <span className="text-[11px] text-slate-500">
                      {scoreBadge.hasScore ? 'Nilai dari evaluasi kuis' : 'Ambil kuis untuk dinilai'}
                    </span>
                    {firstActiveChapter && (
                      <button
                        type="button"
                        onClick={() => onOpenChapterQuiz(subject.id, firstActiveChapter.id)}
                        className="text-xs font-bold text-emerald-700 hover:text-emerald-900 whitespace-nowrap"
                      >
                        {scoreBadge.hasScore ? 'Tingkatkan' : 'Ambil Kuis'} →
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </GameCard>
      </section>

      {/* 7 & 9. DAILY MISSION + AKTIVITAS BELAJAR TERAKHIR */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* 7. Daily Mission */}
        <GameCard tint="yellow" padding="md" className="lg:col-span-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-500 text-white shadow-[0_3px_0_0_#B45309] shrink-0">
                <Target className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900">
                  Daily Mission
                </h2>
                <p className="text-xs text-slate-600">
                  {dailyMissionsCount} misi harian · {completedMissionsCount}/{sortedMissions.length} selesai
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            {sortedMissions.map((mission) => {
              const readyToClaim = mission.progress >= mission.target && !mission.claimed;
              return (
                <div
                  key={mission.id}
                  className="rounded-2xl bg-white p-4 border border-amber-200/70 space-y-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-amber-700">
                      Misi {mission.type} · +{mission.xpReward} XP · +{mission.starReward} Bintang
                    </p>
                    <h3 className="font-display text-base font-bold text-slate-900 mt-0.5">
                      {mission.title}
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5">{mission.description}</p>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                    <div className="flex-1">
                      <ProgressBar
                        value={mission.progress}
                        max={mission.target}
                        theme={mission.claimed ? 'green' : 'yellow'}
                        label={`Progres ${mission.progress}/${mission.target}`}
                        height="sm"
                      />
                    </div>

                    {mission.claimed ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 whitespace-nowrap">
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        Hadiah Diklaim
                      </span>
                    ) : readyToClaim ? (
                      <GameButton
                        variant="success"
                        size="sm"
                        onClick={() => onClaimMission(mission.id)}
                      >
                        Klaim +{mission.xpReward} XP
                      </GameButton>
                    ) : (
                      <GameButton
                        variant="secondary"
                        size="sm"
                        onClick={() => onOpenSubject(mission.subjectId)}
                      >
                        Kerjakan
                      </GameButton>
                    )}
                  </div>
                </div>
              );
            })}

            {classMissions.slice(0, 3).map((cm) => (
              <div
                key={`class-${cm.id}`}
                className="rounded-2xl bg-purple-50/90 p-4 border border-purple-200/80 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-purple-700">
                    Target Belajar · {cm.subjectName} · {cm.dueLabel}
                  </p>
                  <h3 className="font-display text-base font-bold text-slate-900 mt-0.5">
                    {cm.title}
                  </h3>
                </div>
                <GameButton
                  variant="purple"
                  size="sm"
                  onClick={() => onNavigate('study-schedule')}
                >
                  Jadwal
                </GameButton>
              </div>
            ))}
          </div>
        </GameCard>

        {/* 9. Aktivitas Belajar Terakhir */}
        <GameCard tint="white" padding="md" className="lg:col-span-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-purple-600 text-white shadow-[0_3px_0_0_#5B21B6] shrink-0">
                <Trophy className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900">
                  Aktivitas Belajar Terakhir
                </h2>
                <p className="text-xs text-slate-600">Tersinkronisasi otomatis dari akunmu</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('student-progress')}
              className="text-xs font-bold text-purple-700 hover:underline whitespace-nowrap"
            >
              Lihat Nilai
            </button>
          </div>

          {activities.length === 0 ? (
            <div className="rounded-2xl bg-slate-50 border border-dashed border-slate-300 p-6 text-center space-y-3">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-purple-100 text-purple-700">
                <Compass className="h-6 w-6" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <h3 className="font-display text-base font-bold text-slate-900">
                  Belum Ada Aktivitas Belajar
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 max-w-sm mx-auto leading-relaxed">
                  Mulai baca satu materi atau mainkan kuis pertamamu. Setiap pencapaian akan muncul secara langsung di sini!
                </p>
              </div>
              <div className="pt-1">
                <GameButton variant="primary" size="sm" onClick={startFirstAdventure}>
                  <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                  Mulai Belajar Sekarang
                </GameButton>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {activities.slice(0, 6).map((act) => (
                <div
                  key={act.id}
                  className="py-3.5 first:pt-1 last:pb-1 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-xs font-semibold text-indigo-600">
                      {act.subjectName} · {act.activityType} · {act.timeAgo}
                    </p>
                    <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 truncate">
                      {act.title}
                    </h3>
                    <div className="flex items-center gap-2 text-xs text-slate-600">
                      <span className="font-mono font-semibold text-slate-800">{act.scoreLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-0.5 text-amber-600 font-semibold">
                        <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" aria-hidden="true" />
                        {act.starsEarned} Bintang
                      </span>
                    </div>
                  </div>

                  <GameButton
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      if (act.chapterId && act.activityType === 'Kuis') {
                        onOpenChapterQuiz(act.subjectId, act.chapterId);
                      } else if (act.chapterId) {
                        onOpenChapterMaterial(act.subjectId, act.chapterId);
                      } else {
                        onOpenSubject(act.subjectId);
                      }
                    }}
                  >
                    Buka
                  </GameButton>
                </div>
              ))}
            </div>
          )}
        </GameCard>
      </section>
    </div>
  );
}
