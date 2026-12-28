import type {
  AvatarId,
  LearningMission,
  ParentChildSummary,
  RecentActivity,
  SubjectData,
  WeeklyStudyDay,
} from '../types/app';

export const ALLOWED_SUBJECT_IDS = [
  'matematika',
  'ipa',
  'ipas',
  'bahasa-indonesia',
  'bahasa-inggris',
  'ips',
  'ppkn',
  'pendidikan-agama',
  'seni-budaya',
  'tambahan',
] as const;

export interface CloudSubjectState {
  level: number;
  xp: number;
  academicScore: number;
  masteryPercent: number;
  starsEarned: number;
  completedChapters: string[];
  chapterStars: Record<string, number>;
}

export interface CloudMissionState {
  progress: number;
  claimed: boolean;
}

function clampNum(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.round(value)));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Mengonversi array SubjectData menjadi map ringkas & tervalidasi untuk disimpan di Cloud Firestore.
 */
export function serializeSubjectsToCloud(
  subjects: SubjectData[]
): Record<string, CloudSubjectState> {
  const allowedSet = new Set<string>(ALLOWED_SUBJECT_IDS);
  const result: Record<string, CloudSubjectState> = {};

  for (const subj of subjects) {
    if (!allowedSet.has(subj.id)) continue;
    const completedChapters: string[] = [];
    const chapterStars: Record<string, number> = {};

    for (const ch of subj.chapters.slice(0, 12)) {
      if (ch.status === 'completed') {
        completedChapters.push(ch.id.slice(0, 40));
      }
      if (ch.starsEarned > 0) {
        chapterStars[ch.id.slice(0, 40)] = clampNum(ch.starsEarned, 0, ch.maxStars);
      }
    }

    result[subj.id] = {
      level: clampNum(subj.level, 1, 99),
      xp: clampNum(subj.xp, 0, 500000),
      academicScore: clampNum(subj.academicScore, 0, 100),
      masteryPercent: clampNum(subj.masteryPercent, 0, 100),
      starsEarned: clampNum(subj.starsEarned, 0, subj.totalStars),
      completedChapters,
      chapterStars,
    };
  }

  return result;
}

/**
 * Menggabungkan progres mata pelajaran & bab dari Cloud Firestore ke definisi kurikulum dasar.
 */
export function hydrateSubjectsFromCloud(
  baseSubjects: SubjectData[],
  cloudStates?: unknown
): SubjectData[] {
  if (!isRecord(cloudStates)) {
    return baseSubjects;
  }

  return baseSubjects.map((subj) => {
    const raw = cloudStates[subj.id];
    if (!isRecord(raw)) return subj;

    const completedSet = new Set<string>(
      Array.isArray(raw.completedChapters)
        ? raw.completedChapters.filter((v): v is string => typeof v === 'string')
        : []
    );
    const chapterStarsMap = isRecord(raw.chapterStars) ? raw.chapterStars : {};

    let previousCompleted = true;
    const chapters = subj.chapters.map((ch, idx) => {
      const savedStars =
        typeof chapterStarsMap[ch.id] === 'number'
          ? clampNum(chapterStarsMap[ch.id] as number, 0, ch.maxStars)
          : ch.starsEarned;
      const isCompleted = completedSet.has(ch.id) || (savedStars >= 1 && ch.status === 'completed');

      let status: 'completed' | 'active' | 'locked';
      if (isCompleted) {
        status = 'completed';
      } else if (idx === 0 || previousCompleted || ch.status === 'active') {
        status = 'active';
      } else {
        status = 'locked';
      }

      previousCompleted = status === 'completed';

      return {
        ...ch,
        status,
        starsEarned: Math.max(ch.starsEarned, savedStars),
      };
    });

    const computedXp = typeof raw.xp === 'number' ? clampNum(raw.xp, 0, 500000) : subj.xp;
    const computedLevel =
      typeof raw.level === 'number'
        ? clampNum(raw.level, 1, 99)
        : Math.max(1, Math.floor(computedXp / 180) + 1);

    return {
      ...subj,
      level: computedLevel,
      xp: computedXp,
      academicScore:
        typeof raw.academicScore === 'number'
          ? clampNum(raw.academicScore, 0, 100)
          : subj.academicScore,
      masteryPercent:
        typeof raw.masteryPercent === 'number'
          ? clampNum(raw.masteryPercent, 0, 100)
          : subj.masteryPercent,
      starsEarned:
        typeof raw.starsEarned === 'number'
          ? clampNum(raw.starsEarned, 0, subj.totalStars)
          : subj.starsEarned,
      chapters,
    };
  });
}

/**
 * Mengonversi status misi belajar menjadi map ringkas (maks. 12 entri) untuk Firestore.
 */
export function serializeMissionsToCloud(
  missions: LearningMission[]
): Record<string, CloudMissionState> {
  const result: Record<string, CloudMissionState> = {};
  for (const m of missions.slice(0, 12)) {
    result[m.id] = {
      progress: clampNum(m.progress, 0, m.target),
      claimed: Boolean(m.claimed),
    };
  }
  return result;
}

/**
 * Memulihkan status progres & klaim misi dari Cloud Firestore.
 */
export function hydrateMissionsFromCloud(
  baseMissions: LearningMission[],
  cloudStates?: unknown
): LearningMission[] {
  if (!isRecord(cloudStates)) {
    return baseMissions;
  }

  return baseMissions.map((m) => {
    const raw = cloudStates[m.id];
    if (!isRecord(raw)) return m;
    return {
      ...m,
      progress:
        typeof raw.progress === 'number' ? clampNum(raw.progress, 0, m.target) : m.progress,
      claimed: typeof raw.claimed === 'boolean' ? raw.claimed : m.claimed,
    };
  });
}

/**
 * Menjaga struktur data belajar mingguan sesuai batas keamanan Firestore (maks. 7 hari).
 */
export function serializeWeeklyStudyToCloud(weekly: WeeklyStudyDay[]): WeeklyStudyDay[] {
  return weekly.slice(0, 7).map((entry) => ({
    day: String(entry.day || 'Sen').slice(0, 16),
    minutes: clampNum(entry.minutes, 0, 600),
    xp: clampNum(entry.xp, 0, 50000),
  }));
}

export function hydrateWeeklyStudyFromCloud(
  baseWeekly: WeeklyStudyDay[],
  cloudWeekly?: unknown
): WeeklyStudyDay[] {
  if (!Array.isArray(cloudWeekly) || cloudWeekly.length === 0) {
    return baseWeekly;
  }
  const parsed: WeeklyStudyDay[] = [];
  for (const item of cloudWeekly.slice(0, 7)) {
    if (!isRecord(item)) continue;
    parsed.push({
      day: typeof item.day === 'string' && item.day.trim() ? item.day.trim().slice(0, 16) : 'Sen',
      minutes: typeof item.minutes === 'number' ? clampNum(item.minutes, 0, 600) : 0,
      xp: typeof item.xp === 'number' ? clampNum(item.xp, 0, 50000) : 0,
    });
  }
  return parsed.length > 0 ? parsed : baseWeekly;
}

/**
 * Menambahkan menit belajar & XP pada hari ini (Senin = 0 .. Minggu = 6).
 */
export function bumpTodayWeeklyStudy(
  weekly: WeeklyStudyDay[],
  addMinutes: number,
  addXp: number,
  dayIndex?: number
): WeeklyStudyDay[] {
  const safeWeekly = serializeWeeklyStudyToCloud(weekly);
  if (safeWeekly.length === 0) return safeWeekly;
  const jsDay = new Date().getDay(); // 0 Sun .. 6 Sat
  const computedIdx = jsDay === 0 ? 6 : jsDay - 1;
  const targetIdx =
    typeof dayIndex === 'number' && dayIndex >= 0 && dayIndex < safeWeekly.length
      ? dayIndex
      : computedIdx % safeWeekly.length;

  return safeWeekly.map((item, idx) =>
    idx === targetIdx
      ? {
          ...item,
          minutes: clampNum(item.minutes + addMinutes, 0, 600),
          xp: clampNum(item.xp + addXp, 0, 50000),
        }
      : item
  );
}

/**
 * Memformat waktu relatif ramah anak dalam Bahasa Indonesia dari epoch milidetik.
 */
export function formatRelativeTimeId(timestampMs: number, nowMs: number = Date.now()): string {
  const diffSec = Math.max(0, Math.floor((nowMs - timestampMs) / 1000));
  if (diffSec < 60) return 'Baru saja';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} menit lalu`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours} jam lalu`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'Kemarin';
  if (diffDays < 7) return `${diffDays} hari lalu`;
  return `${Math.floor(diffDays / 7)} minggu lalu`;
}

const ZERO_WEEKLY_STUDY: WeeklyStudyDay[] = [
  { day: 'Sen', minutes: 0, xp: 0 },
  { day: 'Sel', minutes: 0, xp: 0 },
  { day: 'Rab', minutes: 0, xp: 0 },
  { day: 'Kam', minutes: 0, xp: 0 },
  { day: 'Jum', minutes: 0, xp: 0 },
  { day: 'Sab', minutes: 0, xp: 0 },
  { day: 'Min', minutes: 0, xp: 0 },
];

/**
 * Menentukan topik fokus nyata siswa berdasarkan nilai penguasaan terendah di Cloud Firestore.
 */
export function deriveStudentFocusTopic(
  data: Record<string, unknown>,
  baseSubjects: SubjectData[]
): string {
  const rawStates = isRecord(data.subjectStates) ? data.subjectStates : null;
  if (!rawStates) return 'Belum ada data evaluasi';

  const recorded: { name: string; mastery: number }[] = [];
  for (const subj of baseSubjects) {
    const raw = rawStates[subj.id];
    if (!isRecord(raw)) continue;
    const score = typeof raw.academicScore === 'number' ? raw.academicScore : 0;
    const mastery = typeof raw.masteryPercent === 'number' ? raw.masteryPercent : 0;
    const xp = typeof raw.xp === 'number' ? raw.xp : 0;
    if (score > 0 || mastery > 0 || xp > 0) {
      recorded.push({ name: subj.name, mastery: clampNum(mastery, 0, 100) });
    }
  }
  if (recorded.length === 0) return 'Belum ada data evaluasi';
  recorded.sort((a, b) => a.mastery - b.mastery);
  const lowest = recorded[0];
  return `${lowest.name} (${lowest.mastery}%)`;
}

/**
 * Membangun ringkasan Dashboard Orang Tua murni dari data nyata siswa di Cloud Firestore (tanpa angka demo).
 */
export function buildParentChildSummaryFromCloud(
  studentId: string,
  data: Record<string, unknown>,
  baseSubjects: SubjectData[],
  schoolName: string,
  recentActivities: RecentActivity[] = []
): ParentChildSummary {
  const grade = typeof data.grade === 'number' ? clampNum(data.grade, 1, 6) : 4;
  const classCode = typeof data.classCode === 'string' && data.classCode.trim() ? data.classCode.trim() : `${grade}A`;
  const name = typeof data.studentName === 'string' && data.studentName.trim() ? data.studentName.trim() : 'Siswa Smart Kids';
  const linkCode = typeof data.linkCode === 'string' ? data.linkCode : '';
  const avatarId: AvatarId =
    data.avatarId === 'explorer' || data.avatarId === 'scholar' || data.avatarId === 'robot'
      ? data.avatarId
      : 'explorer';
  const academicAverage = typeof data.academicAverage === 'number' ? clampNum(data.academicAverage, 0, 100) : 0;
  const masteryPercent = typeof data.masteryPercent === 'number' ? clampNum(data.masteryPercent, 0, 100) : 0;
  const dailyLimitMinutes = typeof data.dailyLimitMinutes === 'number' ? clampNum(data.dailyLimitMinutes, 20, 90) : 45;
  const streakDays = typeof data.streakDays === 'number' ? clampNum(data.streakDays, 0, 3650) : 0;
  const totalXp = typeof data.totalXp === 'number' ? clampNum(data.totalXp, 0, 500000) : 0;
  const totalStars = typeof data.totalStars === 'number' ? clampNum(data.totalStars, 0, 100000) : 0;

  const rawStates = isRecord(data.subjectStates) ? data.subjectStates : {};
  const subjectScores = baseSubjects.map((s) => {
    const raw = isRecord(rawStates[s.id]) ? (rawStates[s.id] as Record<string, unknown>) : null;
    const score = raw && typeof raw.academicScore === 'number' ? clampNum(raw.academicScore, 0, 100) : 0;
    const mastery = raw && typeof raw.masteryPercent === 'number' ? clampNum(raw.masteryPercent, 0, 100) : 0;
    const xp = raw && typeof raw.xp === 'number' ? clampNum(raw.xp, 0, 500000) : 0;
    const completedChapters = Array.isArray(raw?.completedChapters) ? raw.completedChapters.length : 0;
    const hasData = score > 0 || mastery > 0 || xp > 0 || completedChapters > 0;
    return {
      subjectId: s.id,
      name: s.name,
      score,
      mastery,
      theme: s.theme,
      completedChapters,
      totalChapters: s.chapters.length,
      hasData,
    };
  });

  const recordedSubjects = subjectScores.filter((s) => s.hasData);
  const sortedByScore = [...recordedSubjects].sort((a, b) => b.score - a.score);
  const strongSubject = sortedByScore[0]?.name ?? '';
  const focusSubject =
    sortedByScore.length > 1 ? sortedByScore[sortedByScore.length - 1].name : sortedByScore[0]?.name ?? '';

  const weeklyStudy = hydrateWeeklyStudyFromCloud(
    ZERO_WEEKLY_STUDY.map((d) => ({ ...d })),
    data.weeklyStudy
  );
  const weeklyMinutes = weeklyStudy.reduce((sum, d) => sum + d.minutes, 0);

  const lastActivitySummary =
    typeof data.lastActivitySummary === 'string' ? data.lastActivitySummary.trim() : '';
  const recentNotes =
    recentActivities.length > 0
      ? recentActivities.slice(0, 6).map((act) => ({
          title: act.title,
          detail: `${act.subjectName} · ${act.scoreLabel}`,
          time: act.timeAgo,
        }))
      : lastActivitySummary
        ? [
            {
              title: lastActivitySummary,
              detail: 'Aktivitas belajar terbaru tersinkron di Cloud',
              time: 'Terbaru',
            },
          ]
        : [];

  const hasRecordedScores = academicAverage > 0 || recordedSubjects.length > 0;

  const parentTip =
    strongSubject && focusSubject && strongSubject !== focusSubject
      ? `Ajak ${name} berlatih santai 10–15 menit di pelajaran ${focusSubject}, sambil beri pujian atas keunggulannya di ${strongSubject}.`
      : hasRecordedScores
        ? `Terus dampingi ${name} belajar singkat secara rutin agar rasa percaya dirinya semakin tumbuh.`
        : `Ajak ${name} membuka materi atau latihan pertama agar hasil belajarnya langsung terlihat di sini.`;

  return {
    id: studentId,
    name,
    linkCode,
    grade,
    classCode,
    className: `Kelas ${classCode} · ${schoolName}`,
    schoolName,
    avatarId,
    academicAverage,
    masteryPercent,
    weeklyMinutes,
    dailyLimitMinutes,
    streakDays,
    totalXp,
    totalStars,
    hasRecordedScores,
    strongSubject,
    focusSubject,
    parentTip,
    weeklyStudy,
    subjectScores,
    recentNotes,
  };
}
