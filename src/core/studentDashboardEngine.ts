import type {
  LearningMission,
  RecentActivity,
  StudentBadge,
  StudentProfileData,
  SubjectChapter,
  SubjectData,
  WeeklyStudyDay,
} from '../types/app';

export interface AssessedAcademicSummary {
  average: number;
  gradeLetter: string;
  label: string;
  assessedCount: number;
  totalCount: number;
  hasScores: boolean;
}

export interface AcademicScoreBadge {
  gradeLetter: string;
  label: string;
  hasScore: boolean;
}

export interface ContinueLearningTarget {
  subject: SubjectData;
  chapter: SubjectChapter;
  actionType: 'material' | 'quiz';
  statusNote: string;
  ctaLabel: string;
}

export interface MaterialRecommendation {
  subject: SubjectData;
  chapter: SubjectChapter;
  reason: string;
  priorityLabel: string;
  estimatedMinutes: number;
}

const DEFAULT_WEEK_DAYS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'] as const;

/**
 * Menghasilkan daftar mata pelajaran kurikulum bersih (0 progres) bagi akun siswa baru
 * agar tidak pernah menampilkan angka/nilai statis demo milik akun lain.
 */
export function createFreshStudentSubjects(baseSubjects: SubjectData[]): SubjectData[] {
  return baseSubjects.map((subject) => ({
    ...subject,
    level: 1,
    xp: 0,
    academicScore: 0,
    masteryPercent: 0,
    starsEarned: 0,
    chapters: subject.chapters.map((chapter, idx) => ({
      ...chapter,
      status: idx === 0 ? 'active' : 'locked',
      starsEarned: 0,
    })),
  }));
}

/**
 * Menghasilkan daftar misi belajar bersih (progres 0, belum diklaim) untuk siswa baru.
 */
export function createFreshStudentMissions(baseMissions: LearningMission[]): LearningMission[] {
  return baseMissions.map((mission) => ({
    ...mission,
    progress: 0,
    claimed: false,
  }));
}

/**
 * Menghasilkan catatan belajar 7 hari bersih (0 menit, 0 XP) untuk siswa baru.
 */
export function createFreshWeeklyStudy(): WeeklyStudyDay[] {
  return DEFAULT_WEEK_DAYS.map((day) => ({
    day,
    minutes: 0,
    xp: 0,
  }));
}

/**
 * Menghasilkan daftar lencana bersih (belum terbuka) untuk siswa baru.
 */
export function createFreshStudentBadges(baseBadges: StudentBadge[]): StudentBadge[] {
  return baseBadges.map((badge) => ({
    ...badge,
    unlocked: false,
    earnedDate: undefined,
  }));
}

/**
 * Menghitung status lencana secara dinamis berdasarkan progres nyata siswa dari Cloud Firestore.
 */
export function deriveStudentBadges(
  baseBadges: StudentBadge[],
  student: Pick<StudentProfileData, 'totalXp' | 'totalStars' | 'streakDays'>,
  subjects: SubjectData[],
  activities: RecentActivity[]
): StudentBadge[] {
  const math = subjects.find((s) => s.id === 'matematika');
  const ipa = subjects.find((s) => s.id === 'ipas' || s.id === 'ipa');
  const eng = subjects.find((s) => s.id === 'bahasa-inggris');
  const completedAnyChapter = subjects.some((s) => s.chapters.some((c) => c.status === 'completed'));

  return baseBadges.map((badge) => {
    let unlocked = false;
    switch (badge.id) {
      case 'b-1':
        unlocked = (math?.academicScore ?? 0) >= 85 || (math?.starsEarned ?? 0) >= 3;
        break;
      case 'b-2':
        unlocked = student.streakDays >= 5;
        break;
      case 'b-3':
        unlocked = (ipa?.masteryPercent ?? 0) >= 40 || (ipa?.starsEarned ?? 0) >= 2;
        break;
      case 'b-4':
        unlocked = completedAnyChapter || activities.length >= 2;
        break;
      case 'b-5':
        unlocked = student.totalStars >= 15 || student.totalXp >= 500;
        break;
      case 'b-6':
        unlocked = (eng?.masteryPercent ?? 0) >= 50 || (eng?.academicScore ?? 0) >= 80;
        break;
      default:
        unlocked = student.totalXp >= 300;
        break;
    }
    return {
      ...badge,
      unlocked,
      earnedDate: unlocked ? badge.earnedDate ?? 'Diraih di Cloud' : undefined,
    };
  });
}

/**
 * Memetakan skor akademik (0-100) ke predikat rapor SD secara terpisah dari level permainan.
 */
export function getAcademicScoreBadge(score: number): AcademicScoreBadge {
  if (!Number.isFinite(score) || score <= 0) {
    return { gradeLetter: '-', label: 'Belum Dinilai', hasScore: false };
  }
  if (score >= 90) return { gradeLetter: 'A', label: 'Sangat Baik', hasScore: true };
  if (score >= 82) return { gradeLetter: 'A-', label: 'Sangat Baik', hasScore: true };
  if (score >= 75) return { gradeLetter: 'B+', label: 'Baik', hasScore: true };
  if (score >= 68) return { gradeLetter: 'B', label: 'Cukup Baik', hasScore: true };
  return { gradeLetter: 'C', label: 'Perlu Latihan', hasScore: true };
}

/**
 * Menghitung rata-rata nilai akademik HANYA dari mata pelajaran yang sudah memiliki nilai evaluasi (> 0),
 * sehingga siswa yang belum mengerjakan kuis menampilkan status "Belum Ada Nilai" secara jujur.
 */
export function calculateAssessedAcademicSummary(
  subjects: Pick<SubjectData, 'academicScore'>[]
): AssessedAcademicSummary {
  const totalCount = subjects.length;
  const assessed = subjects.filter((s) => Number.isFinite(s.academicScore) && s.academicScore > 0);
  const assessedCount = assessed.length;

  if (assessedCount === 0) {
    return {
      average: 0,
      gradeLetter: '-',
      label: 'Belum Ada Nilai',
      assessedCount: 0,
      totalCount,
      hasScores: false,
    };
  }

  const total = assessed.reduce((sum, item) => sum + item.academicScore, 0);
  const average = Math.round((total / assessedCount) * 10) / 10;
  const badge = getAcademicScoreBadge(average);

  return {
    average,
    gradeLetter: badge.gradeLetter,
    label: badge.label,
    assessedCount,
    totalCount,
    hasScores: true,
  };
}

/**
 * Mengecek apakah siswa yang sedang login sudah memiliki aktivitas atau progres belajar nyata.
 */
export function hasStudentStartedLearning(
  student: Pick<StudentProfileData, 'totalXp' | 'totalStars'>,
  subjects: SubjectData[],
  activities: RecentActivity[]
): boolean {
  if (activities.length > 0) return true;
  if (student.totalXp > 0 || student.totalStars > 0) return true;
  return subjects.some(
    (subj) =>
      subj.xp > 0 ||
      subj.masteryPercent > 0 ||
      subj.academicScore > 0 ||
      subj.starsEarned > 0 ||
      subj.chapters.some((ch) => ch.status === 'completed' || ch.starsEarned > 0)
  );
}

function findPrimaryChapterForSubject(subject: SubjectData): SubjectChapter | undefined {
  return (
    subject.chapters.find((c) => c.status === 'active') ??
    subject.chapters.find((c) => c.status !== 'completed') ??
    subject.chapters[0]
  );
}

/**
 * Menentukan target "Continue Learning" (Lanjutkan Belajar) berdasarkan aktivitas terakhir & progres nyata siswa.
 * Mengembalikan null bila siswa belum pernah memulai belajar sama sekali (untuk menampilkan Empty State).
 */
export function getContinueLearningTarget(
  subjects: SubjectData[],
  activities: RecentActivity[]
): ContinueLearningTarget | null {
  if (subjects.length === 0) return null;

  const latest = activities[0];
  if (latest) {
    const subj = subjects.find((s) => s.id === latest.subjectId);
    if (subj) {
      const matchedChapter = latest.chapterId
        ? subj.chapters.find((c) => c.id === latest.chapterId)
        : undefined;

      if (matchedChapter) {
        if (latest.activityType === 'Materi' && matchedChapter.status !== 'completed') {
          return {
            subject: subj,
            chapter: matchedChapter,
            actionType: 'quiz',
            statusNote: 'Kamu sudah membaca materi bab ini — sekarang saatnya ambil kuis tantangan!',
            ctaLabel: 'Lanjut Kuis Bab',
          };
        }

        if (matchedChapter.status === 'completed') {
          const nextChapter = subj.chapters.find(
            (c) => c.number > matchedChapter.number && c.status !== 'locked'
          );
          if (nextChapter) {
            return {
              subject: subj,
              chapter: nextChapter,
              actionType: 'material',
              statusNote: `Bab ${matchedChapter.number} sudah tuntas! Yuk lanjut ke Bab ${nextChapter.number}.`,
              ctaLabel: 'Lanjut Bab Berikutnya',
            };
          }
        }

        return {
          subject: subj,
          chapter: matchedChapter,
          actionType: latest.activityType === 'Kuis' ? 'quiz' : 'material',
          statusNote: `Terakhir dipelajari ${latest.timeAgo} · ${latest.scoreLabel}`,
          ctaLabel: latest.activityType === 'Kuis' ? 'Ulangi Kuis' : 'Lanjutkan Materi',
        };
      }

      const fallbackChapter = findPrimaryChapterForSubject(subj);
      if (fallbackChapter) {
        return {
          subject: subj,
          chapter: fallbackChapter,
          actionType: 'material',
          statusNote: `Terakhir aktif di ${subj.name} (${latest.timeAgo})`,
          ctaLabel: 'Lanjutkan Belajar',
        };
      }
    }
  }

  // Jika aktivitas subcollection kosong tetapi siswa sudah memiliki XP / progres di Firestore
  const activeProgressedSubject = [...subjects]
    .filter((s) => s.xp > 0 || s.masteryPercent > 0 || s.academicScore > 0)
    .sort((a, b) => b.xp - a.xp)[0];

  if (!activeProgressedSubject) {
    return null;
  }

  const chapter = findPrimaryChapterForSubject(activeProgressedSubject);
  if (!chapter) return null;

  return {
    subject: activeProgressedSubject,
    chapter,
    actionType: 'material',
    statusNote: `Level ${activeProgressedSubject.level} · Penguasaan ${activeProgressedSubject.masteryPercent}%`,
    ctaLabel: 'Lanjutkan Belajar',
  };
}

/**
 * Menghasilkan rekomendasi materi berikutnya secara cerdas berdasarkan jenjang kelas,
 * penguasaan materi terendah, dan target belajar yang belum tuntas.
 */
export function getNextMaterialRecommendation(
  subjects: SubjectData[],
  activities: RecentActivity[],
  studentGrade: number,
  excludeKey?: { subjectId: string; chapterId: string } | null
): MaterialRecommendation | null {
  if (subjects.length === 0) return null;

  const hasActivity =
    activities.length > 0 ||
    subjects.some((s) => s.masteryPercent > 0 || s.academicScore > 0 || s.xp > 0);

  const candidates = subjects
    .map((subject) => {
      const chapter = findPrimaryChapterForSubject(subject);
      if (!chapter) return null;
      const gradeMatch = subject.gradeRange.includes(studentGrade);
      const isExcluded =
        Boolean(excludeKey) &&
        excludeKey?.subjectId === subject.id &&
        excludeKey?.chapterId === chapter.id;

      return {
        subject,
        chapter,
        gradeMatch,
        isExcluded,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  if (candidates.length === 0) return null;

  const nonExcluded = candidates.filter((c) => !c.isExcluded);
  const pool = nonExcluded.length > 0 ? nonExcluded : candidates;

  const sorted = [...pool].sort((a, b) => {
    if (a.gradeMatch !== b.gradeMatch) return a.gradeMatch ? -1 : 1;
    if (a.subject.masteryPercent !== b.subject.masteryPercent) {
      return a.subject.masteryPercent - b.subject.masteryPercent;
    }
    return a.subject.xp - b.subject.xp;
  });

  const best = sorted[0];
  let priorityLabel = 'Rekomendasi Cerdas';
  let reason = `Lanjutkan Bab ${best.chapter.number} untuk naik ke Level ${best.subject.level + 1}.`;

  if (!hasActivity) {
    priorityLabel = 'Mulai dari Sini';
    reason = `Materi pengantar terbaik untuk memulai petualangan Kelas ${studentGrade} SD.`;
  } else if (best.subject.academicScore > 0 && best.subject.academicScore < 80) {
    priorityLabel = 'Tingkatkan Nilai';
    reason = `Nilai ${best.subject.name} saat ini ${best.subject.academicScore} — latihan bab ini bantu tingkatkan hasil akademikmu.`;
  } else if (best.subject.masteryPercent < 50) {
    priorityLabel = 'Fokus Penguasaan';
    reason = `Penguasaan ${best.subject.name} masih ${best.subject.masteryPercent}%. Selesaikan bab ini untuk menambah bintang & penguasaan!`;
  }

  return {
    subject: best.subject,
    chapter: best.chapter,
    reason,
    priorityLabel,
    estimatedMinutes: best.chapter.durationMinutes,
  };
}

/**
 * Mengurutkan misi harian/mingguan: siap diklaim paling atas, lalu misi harian aktif, lalu mingguan, lalu sudah diklaim.
 */
export function sortDailyMissions(missions: LearningMission[]): LearningMission[] {
  return [...missions].sort((a, b) => {
    const aReady = a.progress >= a.target && !a.claimed ? 0 : a.claimed ? 3 : a.type === 'Harian' ? 1 : 2;
    const bReady = b.progress >= b.target && !b.claimed ? 0 : b.claimed ? 3 : b.type === 'Harian' ? 1 : 2;
    if (aReady !== bReady) return aReady - bReady;
    return b.progress / Math.max(1, b.target) - a.progress / Math.max(1, a.target);
  });
}

/**
 * Menentukan kuis tantangan terbaik saat siswa menekan menu "Tantangan".
 */
export function getQuickChallengeTarget(
  subjects: SubjectData[],
  activities: RecentActivity[],
  studentGrade: number
): { subjectId: string; chapterId: string } | null {
  const cont = getContinueLearningTarget(subjects, activities);
  if (cont) {
    return { subjectId: cont.subject.id, chapterId: cont.chapter.id };
  }
  const rec = getNextMaterialRecommendation(subjects, activities, studentGrade);
  if (rec) {
    return { subjectId: rec.subject.id, chapterId: rec.chapter.id };
  }
  const first = subjects[0];
  if (!first || !first.chapters[0]) return null;
  return { subjectId: first.id, chapterId: first.chapters[0].id };
}
