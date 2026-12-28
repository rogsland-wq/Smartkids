import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Clock,
  FileText,
  Gamepad2,
  Lock,
  PlayCircle,
  Sparkles,
  Star,
  Video,
} from 'lucide-react';
import { groupMaterialsByChapter } from '../core/materialEngine';
import type {
  AppPage,
  LearningMaterialRecord,
  SubjectData,
  UserRole,
} from '../types/app';
import { GameButton } from '../components/ui/GameButton';
import { GameCard } from '../components/ui/GameCard';
import { MasteryRing } from '../components/ui/MasteryRing';
import { SubjectArt, SubjectIcon } from '../components/ui/SubjectArt';
import { SUBJECT_THEMES } from '../components/ui/themeTokens';

interface SubjectPageProps {
  role: UserRole;
  subject: SubjectData;
  activeGrade: number;
  assignedClasses?: string[];
  materials: LearningMaterialRecord[];
  completedMaterialIds: ReadonlySet<string>;
  onSelectGrade?: (grade: number) => void;
  onBackToWorld: () => void;
  onOpenMaterialRecord: (material: LearningMaterialRecord) => void;
  onOpenMaterial: (subjectId: string, chapterId: string) => void;
  onOpenQuiz: (subjectId: string, chapterId: string) => void;
  onNavigate?: (page: AppPage) => void;
}

export function SubjectPage({
  role,
  subject,
  activeGrade,
  assignedClasses,
  materials,
  completedMaterialIds,
  onSelectGrade,
  onBackToWorld,
  onOpenMaterialRecord,
  onOpenMaterial,
  onOpenQuiz,
  onNavigate,
}: SubjectPageProps) {
  const theme = SUBJECT_THEMES[subject.theme];
  const isStudent = role === 'student';

  const subjectGradeMaterials = materials.filter(
    (m) => m.subjectId === subject.id && m.grade === activeGrade
  );
  const groupedChapters = groupMaterialsByChapter(subjectGradeMaterials);

  return (
    <div className="space-y-6 animate-pop-in">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackToWorld}
          className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-blue-700 min-h-[40px]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Kembali ke Dunia Belajar
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {!isStudent && onSelectGrade && (
            <div
              role="group"
              aria-label="Pilih jenjang kelas materi"
              className="flex flex-wrap items-center gap-1 p-1 rounded-2xl bg-white border border-slate-200"
            >
              {[1, 2, 3, 4, 5, 6].map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => onSelectGrade(g)}
                    aria-pressed={activeGrade === g}
                    className={`min-h-[34px] px-2.5 py-1 rounded-xl font-display text-xs font-bold transition-colors ${
                      activeGrade === g
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-600 hover:bg-blue-50'
                    }`}
                  >
                    Kls {g}
                  </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Subject Hero Banner */}
      <div className={`rounded-3xl bg-gradient-to-br ${theme.gradientBg} p-5 sm:p-7 text-white ${theme.shadowClass}`}>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7 space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-white/20 backdrop-blur-sm">
                <SubjectIcon icon={subject.icon} subjectId={subject.id} className="h-5 w-5 text-white" />
              </span>
              <p className="text-sm font-semibold text-white/95">
                {subject.islandName} · Kelas {activeGrade} SD · Level Permainan {subject.level}
              </p>
            </div>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-white">
              {subject.name}
            </h2>
            <p className="text-sm sm:text-base text-white/90 max-w-xl leading-relaxed">
              {subject.shortDesc} Pelajari setiap bab dan submateri lengkap dengan contoh soal, ringkasan, dan latihan pemahaman!
            </p>

            <div className="flex flex-wrap items-center gap-6 pt-2 text-sm font-semibold">
              <span>
                Nilai Akademik:{' '}
                <strong className="font-mono text-lg tabular-nums">
                  {subject.academicScore > 0 ? subject.academicScore : 'Belum Dinilai'}
                </strong>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Star className="h-4 w-4 fill-amber-300 text-amber-300" aria-hidden="true" />
                <strong className="font-mono text-lg tabular-nums">
                  {subject.starsEarned}/{subject.totalStars}
                </strong>{' '}
                Bintang
              </span>
              <span>
                Submateri Kelas {activeGrade}:{' '}
                <strong className="font-mono text-lg tabular-nums">{subjectGradeMaterials.length}</strong>
              </span>
            </div>
          </div>

          <div className="lg:col-span-5 flex flex-col sm:flex-row items-center gap-4 lg:justify-end">
            <div className="rounded-2xl overflow-hidden w-full sm:w-52 h-36 border-4 border-white/80 shadow-lg shrink-0">
              <SubjectArt subjectId={subject.id} title={subject.name} className="h-full w-full" />
            </div>
            <div className="rounded-2xl bg-white/95 text-slate-900 p-4 flex flex-col items-center shrink-0">
              <MasteryRing percent={subject.masteryPercent} size={76} strokeWidth={8} theme={subject.theme} />
              <span className="text-xs font-bold text-slate-700 mt-1.5">Penguasaan</span>
            </div>
          </div>
        </div>
      </div>

      {/* Stage 5: Structured Grade-Scoped Chapters & Subchapters */}
      <section aria-labelledby="kurikulum-submateri-heading" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h3 id="kurikulum-submateri-heading" className="font-display text-2xl font-bold text-slate-900">
              Struktur Bab & Submateri — Kelas {activeGrade} SD
            </h3>
            <p className="text-sm text-slate-600">
              {isStudent
                ? `Menampilkan materi resmi Kelas ${activeGrade} sesuai kurikulum SD.`
                : `Menampilkan bab & submateri Kelas ${activeGrade} sesuai kurikulum SD.`}
            </p>
          </div>
        </div>

        {groupedChapters.length === 0 ? (
          <GameCard tint="sky" padding="lg" className="text-center space-y-3">
            <p className="font-display text-lg font-bold text-slate-900">
              Belum ada submateri dipublikasikan untuk {subject.name} Kelas {activeGrade}
            </p>
            <p className="text-sm text-slate-600 max-w-md mx-auto">
              Submateri untuk bab ini sedang disiapkan. Sementara itu, kamu bisa mencoba latihan &amp; evaluasi di bawah!
            </p>
          </GameCard>
        ) : (
          <div className="space-y-5">
            {groupedChapters.map((group) => (
              <GameCard key={group.chapterNumber} tint="white" padding="lg" className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div
                      className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${theme.gradientBg} text-white font-display text-lg font-bold shadow-sm`}
                    >
                      {group.chapterNumber}
                    </div>
                    <div className="min-w-0">
                      <p className={`text-xs font-bold ${theme.text}`}>
                        Bab {group.chapterNumber} · Kelas {activeGrade} SD · {group.subchapters.length} Submateri
                      </p>
                      <h4 className="font-display text-lg sm:text-xl font-bold text-slate-900">
                        {group.chapterTitle}
                      </h4>
                    </div>
                  </div>
                </div>

                {/* Submateri Cards Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {group.subchapters.map((material) => {
                    const isDone = completedMaterialIds.has(material.materialId);
                    const hasVideo = Boolean(material.videoUrl && material.videoUrl.trim().length > 0);
                    return (
                      <div
                        key={material.materialId}
                        className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 transition-colors ${
                          isDone
                            ? 'bg-emerald-50/70 border-emerald-200'
                            : !material.published
                              ? 'bg-amber-50/60 border-amber-200'
                              : 'bg-slate-50/80 border-slate-200/80 hover:border-blue-300 hover:bg-blue-50/40'
                        }`}
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2 text-xs font-bold">
                            <span className="text-blue-700">
                              Submateri {material.subchapterOrder} · {material.subchapterTitle}
                            </span>
                            {isDone ? (
                              <span className="inline-flex items-center gap-1 text-emerald-700">
                                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                Dipelajari
                              </span>
                            ) : !material.published ? (
                              <span className="text-amber-700">Draf</span>
                            ) : null}
                          </div>

                          <h5 className="font-display text-base font-bold text-slate-900 leading-snug">
                            {material.title}
                          </h5>
                          <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                            {material.explanation}
                          </p>

                          <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] font-semibold text-slate-500">
                            <span className="inline-flex items-center gap-1">
                              <FileText className="h-3.5 w-3.5 text-blue-500" aria-hidden="true" />
                              Contoh Soal
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Sparkles className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                              Latihan Pemahaman
                            </span>
                            {hasVideo && (
                              <span className="inline-flex items-center gap-1 text-purple-700">
                                <Video className="h-3.5 w-3.5" aria-hidden="true" />
                                Ada Video
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="pt-1">
                          <GameButton
                            variant={isDone ? 'success' : 'primary'}
                            size="sm"
                            fullWidth
                            onClick={() => onOpenMaterialRecord(material)}
                          >
                            <PlayCircle className="h-4 w-4" aria-hidden="true" />
                            {isDone ? 'Ulangi Submateri' : 'Pelajari Submateri'}
                          </GameButton>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </GameCard>
            ))}
          </div>
        )}
      </section>

      {/* Interactive Chapter Quizzes */}
      <section aria-labelledby="kuis-bab-heading" className="space-y-4">
        <div>
          <h3 id="kuis-bab-heading" className="font-display text-2xl font-bold text-slate-900">
            Arena Kuis Tantangan {subject.name}
          </h3>
          <p className="text-sm text-slate-600">
            Setelah mempelajari submateri di atas, taklukkan kuis untuk mendapatkan bintang & nilai akademik!
          </p>
        </div>

        <div className="space-y-3.5">
          {subject.chapters.map((chapter) => {
            const isLocked = chapter.status === 'locked' && isStudent;
            const isCompleted = chapter.status === 'completed';

            return (
              <GameCard
                key={chapter.id}
                tint={isCompleted ? 'green' : isLocked ? 'white' : 'blue'}
                padding="md"
                className={isLocked ? 'opacity-75' : ''}
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="flex items-start gap-4 min-w-0">
                    <div
                      className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl font-display text-lg font-bold ${
                        isCompleted
                          ? 'bg-emerald-600 text-white'
                          : isLocked
                            ? 'bg-slate-200 text-slate-500'
                            : 'bg-blue-600 text-white'
                      }`}
                    >
                      {isLocked ? <Lock className="h-5 w-5" aria-hidden="true" /> : chapter.number}
                    </div>

                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-semibold text-slate-500">
                        <span className={isCompleted ? 'text-emerald-700' : 'text-blue-700'}>
                          Tantangan Bab {chapter.number} · {isCompleted ? 'Tuntas' : isLocked ? 'Terkunci' : 'Siap Dimainkan'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                          {chapter.durationMinutes} menit
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{chapter.quizQuestions.length} Soal Kuis</span>
                      </div>

                      <h4 className="font-display text-lg font-bold text-slate-900">{chapter.title}</h4>
                      <p className="text-sm text-slate-600">{chapter.description}</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 shrink-0">
                    <GameButton
                      variant="secondary"
                      size="sm"
                      disabled={isLocked}
                      onClick={() => onOpenMaterial(subject.id, chapter.id)}
                    >
                      <BookOpen className="h-4 w-4" aria-hidden="true" />
                      Ringkasan Bab
                    </GameButton>
                    {isStudent && (
                      <GameButton
                        variant="primary"
                        size="sm"
                        disabled={isLocked}
                        onClick={() => onOpenQuiz(subject.id, chapter.id)}
                      >
                        <Gamepad2 className="h-4 w-4" aria-hidden="true" />
                        Mulai Kuis
                      </GameButton>
                    )}
                  </div>
                </div>
              </GameCard>
            );
          })}
        </div>
      </section>
    </div>
  );
}
