import type { QuizQuestion, SubjectData, UserRole } from '../types/app';

export interface QuizSummary {
  correctCount: number;
  totalQuestions: number;
  score: number;
  accuracyPercent: number;
  starsEarned: number;
  xpEarned: number;
  predicate: 'Luar Biasa!' | 'Hebat Sekali!' | 'Bagus!' | 'Ayo Coba Lagi!';
}

export interface LevelProgress {
  level: number;
  currentLevelXp: number;
  nextLevelXp: number;
  percent: number;
}

export interface ValidationResult {
  valid: boolean;
  errors: Record<string, string>;
}

/**
 * Menghitung ringkasan hasil kuis siswa berdasarkan jawaban dan streak.
 */
export function calculateQuizSummary(
  answers: (number | null)[],
  questions: QuizQuestion[],
  maxStreak: number
): QuizSummary {
  const totalQuestions = questions.length;
  if (totalQuestions === 0) {
    return {
      correctCount: 0,
      totalQuestions: 0,
      score: 0,
      accuracyPercent: 0,
      starsEarned: 0,
      xpEarned: 0,
      predicate: 'Ayo Coba Lagi!',
    };
  }

  let correctCount = 0;
  let baseXp = 0;

  questions.forEach((q, idx) => {
    if (answers[idx] === q.correctIndex) {
      correctCount += 1;
      baseXp += q.xpReward;
    }
  });

  const accuracyPercent = Math.round((correctCount / totalQuestions) * 100);
  const score = accuracyPercent;
  const streakBonus = Math.max(0, maxStreak - 1) * 15;
  const xpEarned = baseXp + (correctCount > 0 ? streakBonus : 10);

  let starsEarned = 0;
  let predicate: QuizSummary['predicate'] = 'Ayo Coba Lagi!';

  if (accuracyPercent >= 90) {
    starsEarned = 3;
    predicate = 'Luar Biasa!';
  } else if (accuracyPercent >= 70) {
    starsEarned = 2;
    predicate = 'Hebat Sekali!';
  } else if (accuracyPercent >= 45) {
    starsEarned = 1;
    predicate = 'Bagus!';
  }

  return {
    correctCount,
    totalQuestions,
    score,
    accuracyPercent,
    starsEarned,
    xpEarned,
    predicate,
  };
}

/**
 * Menghitung rata-rata penguasaan materi seluruh mata pelajaran (0-100).
 */
export function calculateOverallMastery(subjects: Pick<SubjectData, 'masteryPercent'>[]): number {
  if (subjects.length === 0) return 0;
  const total = subjects.reduce((sum, item) => sum + item.masteryPercent, 0);
  return Math.round(total / subjects.length);
}

/**
 * Menghitung nilai akademik rata-rata dan predikat huruf SD.
 */
export function calculateAcademicAverage(
  subjects: Pick<SubjectData, 'academicScore'>[]
): { average: number; gradeLetter: string; label: string } {
  if (subjects.length === 0) {
    return { average: 0, gradeLetter: '-', label: 'Belum Ada Nilai' };
  }

  const total = subjects.reduce((sum, item) => sum + item.academicScore, 0);
  const average = Math.round((total / subjects.length) * 10) / 10;

  if (average >= 90) return { average, gradeLetter: 'A', label: 'Sangat Baik' };
  if (average >= 82) return { average, gradeLetter: 'A-', label: 'Sangat Baik' };
  if (average >= 75) return { average, gradeLetter: 'B+', label: 'Baik' };
  if (average >= 68) return { average, gradeLetter: 'B', label: 'Cukup Baik' };
  return { average, gradeLetter: 'C', label: 'Perlu Latihan' };
}

/**
 * Menghitung level karakter dan progres XP (setiap level membutuhkan 250 XP).
 */
export function getLevelProgress(totalXp: number, xpPerLevel = 250): LevelProgress {
  const safeXp = Math.max(0, Math.floor(totalXp));
  const level = Math.floor(safeXp / xpPerLevel) + 1;
  const currentLevelXp = safeXp % xpPerLevel;
  const percent = Math.round((currentLevelXp / xpPerLevel) * 100);

  return {
    level,
    currentLevelXp,
    nextLevelXp: xpPerLevel,
    percent,
  };
}

/**
 * Validasi formulir Login (tidak mengizinkan input kosong atau format salah).
 */
export function validateLoginForm(identifier: string, password: string): ValidationResult {
  const errors: Record<string, string> = {};
  const trimmedId = identifier.trim();

  if (!trimmedId) {
    errors.identifier = 'Nama pengguna atau email wajib diisi.';
  } else if (trimmedId.length < 3) {
    errors.identifier = 'Masukkan minimal 3 karakter.';
  }

  if (!password.trim()) {
    errors.password = 'Kata sandi wajib diisi.';
  } else if (password.trim().length < 4) {
    errors.password = 'Kata sandi minimal 4 karakter.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

/**
 * Validasi formulir Pendaftaran akun demo baru.
 */
export function validateRegisterForm(input: {
  name: string;
  email: string;
  password: string;
  role: UserRole;
  grade?: number;
}): ValidationResult {
  const errors: Record<string, string> = {};

  if (!input.name.trim() || input.name.trim().length < 2) {
    errors.name = 'Nama lengkap minimal 2 karakter.';
  }

  const emailTrimmed = input.email.trim();
  if (!emailTrimmed) {
    errors.email = 'Email wajib diisi.';
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailTrimmed)) {
    errors.email = 'Format email belum sesuai (contoh: bima@smartkids.id).';
  }

  if (!input.password.trim() || input.password.trim().length < 6) {
    errors.password = 'Kata sandi minimal 6 karakter.';
  }

  if (input.role === 'student') {
    const gradeNum = input.grade ?? 0;
    if (gradeNum < 1 || gradeNum > 6) {
      errors.grade = 'Pilih kelas SD antara Kelas 1 sampai Kelas 6.';
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

/**
 * Menentukan halaman beranda default berdasarkan peran pengguna.
 */
export function getDefaultHomeForRole(role: UserRole) {
  switch (role) {
    case 'parent':
      return 'parent-dashboard' as const;
    case 'teacher':
      return 'teacher-dashboard' as const;
    case 'admin':
      return 'admin-dashboard' as const;
    case 'student':
    default:
      return 'student-dashboard' as const;
  }
}
