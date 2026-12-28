import type {
  StudyDayOfWeek,
  StudyScheduleActivityType,
  StudyScheduleInput,
  StudyScheduleItem,
} from '../types/app';

export interface StudyDayMeta {
  id: StudyDayOfWeek;
  label: string;
  shortLabel: string;
  order: number;
  jsDayIndex: number; // 0 = Sunday .. 6 = Saturday
}

export const STUDY_DAYS: StudyDayMeta[] = [
  { id: 'senin', label: 'Senin', shortLabel: 'Sen', order: 0, jsDayIndex: 1 },
  { id: 'selasa', label: 'Selasa', shortLabel: 'Sel', order: 1, jsDayIndex: 2 },
  { id: 'rabu', label: 'Rabu', shortLabel: 'Rab', order: 2, jsDayIndex: 3 },
  { id: 'kamis', label: 'Kamis', shortLabel: 'Kam', order: 3, jsDayIndex: 4 },
  { id: 'jumat', label: 'Jumat', shortLabel: 'Jum', order: 4, jsDayIndex: 5 },
  { id: 'sabtu', label: 'Sabtu', shortLabel: 'Sab', order: 5, jsDayIndex: 6 },
  { id: 'minggu', label: 'Minggu', shortLabel: 'Min', order: 6, jsDayIndex: 0 },
];

export const STUDY_ACTIVITY_META: Record<
  StudyScheduleActivityType,
  { label: string; badgeClass: string; targetPage: 'learning-world' | 'edu-games' | 'quiz' }
> = {
  materi: {
    label: 'Materi Belajar',
    badgeClass: 'bg-blue-50 text-blue-800 border-blue-200',
    targetPage: 'learning-world',
  },
  game: {
    label: 'Game Edukasi',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    targetPage: 'edu-games',
  },
  latihan: {
    label: 'Latihan Soal',
    badgeClass: 'bg-purple-50 text-purple-800 border-purple-200',
    targetPage: 'quiz',
  },
  evaluasi: {
    label: 'Evaluasi Harian',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    targetPage: 'quiz',
  },
};

const DAY_ORDER_MAP: Record<StudyDayOfWeek, number> = {
  senin: 0,
  selasa: 1,
  rabu: 2,
  kamis: 3,
  jumat: 4,
  sabtu: 5,
  minggu: 6,
};

export function getTodayStudyDay(now: Date = new Date()): StudyDayOfWeek {
  const jsDay = now.getDay();
  const found = STUDY_DAYS.find((d) => d.jsDayIndex === jsDay);
  return found ? found.id : 'senin';
}

export function getLocalDateKey(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getStudyDayLabel(day: StudyDayOfWeek): string {
  return STUDY_DAYS.find((d) => d.id === day)?.label ?? 'Senin';
}

export function validateStudyScheduleInput(input: StudyScheduleInput): {
  valid: boolean;
  errors: Record<string, string>;
} {
  const errors: Record<string, string> = {};

  if (!input.studentId || input.studentId.trim().length < 2) {
    errors.studentId = 'Pilih anak terlebih dahulu.';
  }
  if (!DAY_ORDER_MAP.hasOwnProperty(input.dayOfWeek)) {
    errors.dayOfWeek = 'Pilih hari belajar yang valid.';
  }
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test((input.startTime || '').trim())) {
    errors.startTime = 'Format jam mulai harus HH:MM (contoh 16:00).';
  }
  const dur = Number(input.durationMinutes);
  if (!Number.isFinite(dur) || dur < 10 || dur > 120) {
    errors.durationMinutes = 'Durasi belajar harus antara 10 hingga 120 menit.';
  }
  if (!input.subjectId || input.subjectId.trim().length < 2) {
    errors.subjectId = 'Pilih mata pelajaran.';
  }
  if (!input.topicTitle || input.topicTitle.trim().length < 3) {
    errors.topicTitle = 'Tuliskan topik atau target belajar minimal 3 karakter.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function sortStudySchedules(items: StudyScheduleItem[]): StudyScheduleItem[] {
  return [...items].sort((a, b) => {
    const dayDiff = (DAY_ORDER_MAP[a.dayOfWeek] ?? 0) - (DAY_ORDER_MAP[b.dayOfWeek] ?? 0);
    if (dayDiff !== 0) return dayDiff;
    return a.startTime.localeCompare(b.startTime);
  });
}

export function isScheduleCompletedOnDate(
  item: StudyScheduleItem,
  dateKey: string
): boolean {
  return Array.isArray(item.completedDates) && item.completedDates.includes(dateKey);
}

export function toggleScheduleCompletedDate(
  item: StudyScheduleItem,
  dateKey: string
): StudyScheduleItem {
  const current = Array.isArray(item.completedDates) ? item.completedDates : [];
  const exists = current.includes(dateKey);
  const nextDates = exists
    ? current.filter((d) => d !== dateKey)
    : [...current, dateKey].slice(-60);
  return {
    ...item,
    completedDates: nextDates,
    updatedAtMs: Date.now(),
  };
}

export interface StudyScheduleStats {
  totalWeeklySessions: number;
  totalWeeklyMinutes: number;
  todaySessions: StudyScheduleItem[];
  todayTotal: number;
  todayCompleted: number;
  todayPercent: number;
}

export function computeStudyScheduleStats(
  items: StudyScheduleItem[],
  todayDay: StudyDayOfWeek,
  todayDateKey: string
): StudyScheduleStats {
  const sorted = sortStudySchedules(items);
  const totalWeeklySessions = sorted.length;
  const totalWeeklyMinutes = sorted.reduce(
    (sum, item) => sum + Math.max(0, Number(item.durationMinutes) || 0),
    0
  );
  const todaySessions = sorted.filter((item) => item.dayOfWeek === todayDay);
  const todayTotal = todaySessions.length;
  const todayCompleted = todaySessions.filter((item) =>
    isScheduleCompletedOnDate(item, todayDateKey)
  ).length;
  const todayPercent = todayTotal > 0 ? Math.round((todayCompleted / todayTotal) * 100) : 0;

  return {
    totalWeeklySessions,
    totalWeeklyMinutes,
    todaySessions,
    todayTotal,
    todayCompleted,
    todayPercent,
  };
}

export function createStarterStudySchedules(params: {
  studentId: string;
  studentName: string;
  parentId: string;
}): StudyScheduleItem[] {
  const now = Date.now();
  const base: Omit<StudyScheduleItem, 'scheduleId' | 'createdAtMs' | 'updatedAtMs'>[] = [
    {
      studentId: params.studentId,
      studentName: params.studentName,
      parentId: params.parentId,
      dayOfWeek: 'senin',
      startTime: '16:00',
      durationMinutes: 25,
      subjectId: 'matematika',
      subjectName: 'Matematika',
      activityType: 'materi',
      topicTitle: 'Membaca Materi & Contoh Soal Matematika',
      notes: 'Selesaikan 1 subbab dan catat bagian yang belum dipahami.',
      completedDates: [],
    },
    {
      studentId: params.studentId,
      studentName: params.studentName,
      parentId: params.parentId,
      dayOfWeek: 'selasa',
      startTime: '16:00',
      durationMinutes: 20,
      subjectId: 'bahasa-indonesia',
      subjectName: 'Bahasa Indonesia',
      activityType: 'game',
      topicTitle: 'Main Kartu Memori Ilmu & Kosakata',
      notes: 'Belajar sambil bermain agar tidak bosan.',
      completedDates: [],
    },
    {
      studentId: params.studentId,
      studentName: params.studentName,
      parentId: params.parentId,
      dayOfWeek: 'rabu',
      startTime: '16:30',
      durationMinutes: 25,
      subjectId: 'ipas',
      subjectName: 'IPAS',
      activityType: 'latihan',
      topicTitle: 'Latihan Soal IPAS & Tebak Fakta',
      notes: 'Target ketuntasan minimal 80.',
      completedDates: [],
    },
    {
      studentId: params.studentId,
      studentName: params.studentName,
      parentId: params.parentId,
      dayOfWeek: 'kamis',
      startTime: '16:00',
      durationMinutes: 20,
      subjectId: 'matematika',
      subjectName: 'Matematika',
      activityType: 'game',
      topicTitle: 'Tantangan Balon Hitung Cepat',
      notes: 'Kejar 3 bintang dan kombo beruntun!',
      completedDates: [],
    },
    {
      studentId: params.studentId,
      studentName: params.studentName,
      parentId: params.parentId,
      dayOfWeek: 'jumat',
      startTime: '16:00',
      durationMinutes: 30,
      subjectId: 'pancasila',
      subjectName: 'Pendidikan Pancasila',
      activityType: 'evaluasi',
      topicTitle: 'Evaluasi Mingguan & Ulasan Belajar',
      notes: 'Tinjau hasil analisis belajar bersama orang tua.',
      completedDates: [],
    },
  ];

  return base.map((item, idx) => ({
    ...item,
    scheduleId: `sched_${params.studentId.slice(0, 8)}_${idx + 1}_${now}`,
    createdAtMs: now + idx,
    updatedAtMs: now + idx,
  }));
}
