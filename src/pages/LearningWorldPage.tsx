import { BookOpen, Compass, Lock, Play, Star } from 'lucide-react';
import { GENERATED_ASSETS } from '../demo/assets';
import type { AppPage, LearningMaterialRecord, SubjectData, UserRole } from '../types/app';
import { GameButton } from '../components/ui/GameButton';
import { GameCard } from '../components/ui/GameCard';
import { GameImage } from '../components/ui/GameImage';
import { ProgressBar } from '../components/ui/ProgressBar';
import { SubjectArt, SubjectIcon } from '../components/ui/SubjectArt';
import { SUBJECT_THEMES } from '../components/ui/themeTokens';

interface LearningWorldPageProps {
  role: UserRole;
  subjects: SubjectData[];
  materials: LearningMaterialRecord[];
  selectedGrade: number;
  studentGrade: number;
  assignedClasses?: string[];
  onSelectGrade: (grade: number) => void;
  onOpenSubject: (subjectId: string) => void;
  onNavigate?: (page: AppPage) => void;
}

export function LearningWorldPage({
  role,
  subjects,
  materials,
  selectedGrade,
  studentGrade,
  assignedClasses,
  onSelectGrade,
  onOpenSubject,
  onNavigate,
}: LearningWorldPageProps) {
  const isStudent = role === 'student';
  const effectiveGrade = isStudent ? studentGrade : selectedGrade;

  const visibleSubjects = subjects.filter((s) => s.gradeRange.includes(effectiveGrade));

  const getMaterialCountForSubject = (subjectId: string) =>
    materials.filter((m) => m.subjectId === subjectId && m.grade === effectiveGrade).length;

  return (
    <div className="space-y-6 animate-pop-in">
      {/* Header & Role-Aware Grade Scope */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-blue-600 flex items-center gap-1.5">
            <Compass className="h-4 w-4" aria-hidden="true" />
            Peta Petualangan 8 Mata Pelajaran SD
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 mt-0.5">
            Dunia Belajar Smart Kids
          </h2>
          <p className="text-sm text-slate-600">
            {isStudent
              ? `Menampilkan seluruh 8 pulau mata pelajaran & materi khusus untuk Kelas ${effectiveGrade} SD sesuai akunmu.`
              : 'Pilih jenjang kelas SD (1–6) untuk meninjau struktur Bab, Submateri, dan latihan interaktif.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isStudent ? (
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-blue-50 border border-blue-200 text-blue-800 text-xs sm:text-sm font-bold">
              <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Kurikulum Khusus Kelas {effectiveGrade} SD</span>
            </div>
          ) : (
            <div
              role="group"
              aria-label="Filter kelas SD"
              className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-2xl bg-white border border-slate-200 shadow-sm"
            >
              {[1, 2, 3, 4, 5, 6].map((grade) => {
                const active = effectiveGrade === grade;
                return (
                  <button
                    key={grade}
                    type="button"
                    onClick={() => onSelectGrade(grade)}
                    aria-pressed={active}
                    className={`min-h-[38px] px-3 py-1.5 rounded-xl font-display text-xs sm:text-sm font-bold transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'text-slate-600 hover:bg-blue-50 hover:text-blue-700'
                    }`}
                  >
                    Kelas {grade}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* 3D Archipelago Panorama Map */}
      <GameCard tint="sky" padding="sm" className="overflow-hidden">
        <div className="relative rounded-2xl overflow-hidden aspect-[16/9] sm:aspect-[21/10] w-full bg-sky-100">
          <GameImage
            src={GENERATED_ASSETS.worldMapPanorama}
            alt="Peta 3D Kepulauan Dunia Belajar Smart Kids Academy"
            className="h-full w-full object-cover"
          />
        </div>
      </GameCard>

      {/* 8 Subject Island Quest Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
        {visibleSubjects.map((subject) => {
          const theme = SUBJECT_THEMES[subject.theme];
          const materialCount = getMaterialCountForSubject(subject.id);
          return (
            <GameCard
              key={subject.id}
              tint="white"
              padding="none"
              interactive
              className="overflow-hidden flex flex-col justify-between"
            >
              <div>
                <div className="relative">
                  <SubjectArt subjectId={subject.id} title={subject.islandName} className="h-40 w-full" />
                  <span
                    className={`absolute top-3 left-3 flex h-10 w-10 items-center justify-center rounded-2xl bg-white/95 shadow-md ${theme.text}`}
                    aria-hidden="true"
                  >
                    <SubjectIcon icon={subject.icon} subjectId={subject.id} className="h-5 w-5" />
                  </span>
                </div>
                <div className="p-4 sm:p-5 space-y-3">
                  <div>
                    <p className={`text-xs font-bold ${theme.text}`}>
                      {subject.islandName} · Kelas {effectiveGrade}
                    </p>
                    <h3 className="font-display text-lg sm:text-xl font-bold text-slate-900 mt-0.5 leading-snug">
                      {subject.name}
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-600 mt-1 line-clamp-2">
                      {subject.shortDesc}
                    </p>
                  </div>

                  <div className="flex items-center justify-between text-xs font-semibold text-slate-600 gap-2">
                    <span className="inline-flex items-center gap-1">
                      <BookOpen className="h-3.5 w-3.5 text-blue-600 shrink-0" aria-hidden="true" />
                      {materialCount > 0 ? `${materialCount} Submateri` : `${subject.chapters.length} Bab`}
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono text-amber-600 tabular-nums">
                      <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" aria-hidden="true" />
                      {subject.starsEarned}/{subject.totalStars}
                    </span>
                  </div>

                  <ProgressBar value={subject.masteryPercent} theme={subject.theme} showValue height="sm" />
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
                  Buka Pelajaran
                </GameButton>
              </div>
            </GameCard>
          );
        })}
      </div>
    </div>
  );
}
