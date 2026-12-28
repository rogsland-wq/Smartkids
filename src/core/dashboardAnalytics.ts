import type {
  AssessmentQuestionRecord,
  AssessmentResultRecord,
  DashboardTimePeriod,
  ExamScheduleRecord,
  LearningDiagnosisRecord,
  LearningMaterialRecord,
  ParentChildSummary,
  RecentActivity,
  SubjectData,
  SubjectTheme,
  TeacherDashboardFilters,
  TeacherStudentItem,
  WeeklyStudyDay,
} from '../types/app';

// =========================================================================
// SHARED TIME & FORMATTING HELPERS
// =========================================================================

const DAY_MS = 24 * 60 * 60 * 1000;

export function getPeriodStartMs(period: DashboardTimePeriod, nowMs: number = Date.now()): number {
  if (period === '7d') return nowMs - 7 * DAY_MS;
  if (period === '30d') return nowMs - 30 * DAY_MS;
  if (period === '90d') return nowMs - 90 * DAY_MS;
  return 0;
}

export function isTimestampWithinPeriod(
  timestampMs: number,
  period: DashboardTimePeriod,
  nowMs: number = Date.now()
): boolean {
  if (period === 'all') return true;
  if (!Number.isFinite(timestampMs) || timestampMs <= 0) return false;
  return timestampMs >= getPeriodStartMs(period, nowMs);
}

export function formatShortDateId(timestampMs: number): string {
  if (!Number.isFinite(timestampMs) || timestampMs <= 0) return '-';
  const d = new Date(timestampMs);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
}

export function formatDurationFriendly(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  if (safe === 0) return '0 menit';
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  if (hours === 0) return `${mins} menit`;
  if (mins === 0) return `${hours} jam`;
  return `${hours} jam ${mins} menit`;
}

export function formatModeFriendly(mode: AssessmentResultRecord['mode']): string {
  switch (mode) {
    case 'latihan':
      return 'Latihan Mandiri';
    case 'kuis':
      return 'Kuis Harian';
    case 'evaluasi':
      return 'Evaluasi Bab';
    case 'ujian':
      return 'Ujian Sekolah';
    default:
      return 'Latihan';
  }
}

export function getParentFriendlyLevelLabel(score: number | null): {
  label: string;
  tone: 'emerald' | 'blue' | 'amber' | 'slate';
} {
  if (score === null) return { label: 'Belum ada nilai', tone: 'slate' };
  if (score >= 85) return { label: 'Sangat Baik', tone: 'emerald' };
  if (score >= 75) return { label: 'Sudah Baik', tone: 'blue' };
  if (score >= 60) return { label: 'Sedang Berkembang', tone: 'amber' };
  return { label: 'Perlu Didampingi', tone: 'amber' };
}

// =========================================================================
// PARENT DASHBOARD PURE ANALYTICS (ZERO TECHNICAL JARGON, DB-DRIVEN)
// =========================================================================

export interface ParentSubjectOverviewItem {
  subjectId: string;
  name: string;
  theme: SubjectTheme;
  score: number | null;
  masteryPercent: number;
  attemptsCount: number;
  statusLabel: string;
  statusTone: 'emerald' | 'blue' | 'amber' | 'slate';
}

export interface ParentTopicItem {
  id: string;
  subjectName: string;
  chapterTitle: string;
  topicTitle: string;
  score: number;
  note: string;
}

export interface ParentProgressTrendPoint {
  id: string;
  label: string;
  fullDate: string;
  score: number;
  subjectName: string;
  modeLabel: string;
}

export interface ParentLearningHistoryItem {
  id: string;
  dateLabel: string;
  timestampMs: number;
  subjectId: string;
  subjectName: string;
  title: string;
  kindLabel: string;
  score: number | null;
  scoreText: string;
  durationMinutes: number;
  note: string;
}

export interface ParentDashboardAnalytics {
  subjectOverview: ParentSubjectOverviewItem[];
  overallAverageScore: number | null;
  overallMasteryPercent: number;
  totalCompletedAssessments: number;
  totalStudyMinutesWeek: number;
  averageDailyMinutes: number;
  weeklyStudyDays: WeeklyStudyDay[];
  progressTrend: ParentProgressTrendPoint[];
  masteredTopics: ParentTopicItem[];
  unmasteredTopics: ParentTopicItem[];
  learningHistory: ParentLearningHistoryItem[];
  recentActivities: RecentActivity[];
  strongSubjectName: string | null;
  focusSubjectName: string | null;
  friendlySummary: string;
  homeGuidanceTips: string[];
}

const DEFAULT_WEEK_DAYS: WeeklyStudyDay[] = [
  { day: 'Sen', minutes: 0, xp: 0 },
  { day: 'Sel', minutes: 0, xp: 0 },
  { day: 'Rab', minutes: 0, xp: 0 },
  { day: 'Kam', minutes: 0, xp: 0 },
  { day: 'Jum', minutes: 0, xp: 0 },
  { day: 'Sab', minutes: 0, xp: 0 },
  { day: 'Min', minutes: 0, xp: 0 },
];

export function buildParentDashboardAnalytics(params: {
  child: ParentChildSummary;
  results: AssessmentResultRecord[];
  activities: RecentActivity[];
  diagnosis?: LearningDiagnosisRecord | null;
  subjectsCatalog: SubjectData[];
  passingScore?: number;
}): ParentDashboardAnalytics {
  const { child, results, activities, diagnosis, subjectsCatalog, passingScore = 75 } = params;
  const childResults = [...results]
    .filter((r) => r.studentId === child.id)
    .sort((a, b) => a.createdAtMs - b.createdAtMs);

  // 1. Nilai Seluruh Mata Pelajaran (8 mapel SD dari data nyata)
  const subjectOverview: ParentSubjectOverviewItem[] = subjectsCatalog.map((subj) => {
    const subjResults = childResults.filter((r) => r.subjectId === subj.id);
    const savedState = child.subjectScores.find(
      (s) => s.subjectId === subj.id || s.name.toLowerCase() === subj.name.toLowerCase()
    );

    let score: number | null = null;
    if (subjResults.length > 0) {
      score = Math.round(
        subjResults.reduce((acc, r) => acc + r.finalScore, 0) / subjResults.length
      );
    } else if (savedState && savedState.hasData && savedState.score > 0) {
      score = Math.round(savedState.score);
    }

    const masteryPercent =
      subjResults.length > 0
        ? Math.max(savedState?.mastery ?? 0, score ?? 0)
        : savedState?.hasData
          ? Math.round(savedState.mastery)
          : 0;

    const levelMeta = getParentFriendlyLevelLabel(score);

    return {
      subjectId: subj.id,
      name: subj.name,
      theme: subj.theme,
      score,
      masteryPercent,
      attemptsCount: subjResults.length,
      statusLabel: levelMeta.label,
      statusTone: levelMeta.tone,
    };
  });

  const scoredSubjects = subjectOverview.filter((s) => s.score !== null);
  const overallAverageScore =
    childResults.length > 0
      ? Math.round(
          childResults.reduce((sum, r) => sum + r.finalScore, 0) / childResults.length
        )
      : scoredSubjects.length > 0
        ? Math.round(
            scoredSubjects.reduce((sum, s) => sum + (s.score ?? 0), 0) / scoredSubjects.length
          )
        : child.hasRecordedScores && child.academicAverage > 0
          ? child.academicAverage
          : null;

  const overallMasteryPercent =
    scoredSubjects.length > 0
      ? Math.round(
          scoredSubjects.reduce((sum, s) => sum + s.masteryPercent, 0) / scoredSubjects.length
        )
      : child.masteryPercent;

  // 2. Durasi belajar 7 hari
  const weeklyStudyDays: WeeklyStudyDay[] =
    child.weeklyStudy && child.weeklyStudy.length > 0
      ? child.weeklyStudy
      : DEFAULT_WEEK_DAYS.map((d) => ({ ...d }));

  const weeklyMinutesFromDays = weeklyStudyDays.reduce((sum, d) => sum + d.minutes, 0);
  const resultsMinutes = Math.round(
    childResults.reduce((sum, r) => sum + r.durationSeconds, 0) / 60
  );
  const totalStudyMinutesWeek =
    weeklyMinutesFromDays > 0 ? weeklyMinutesFromDays : Math.max(child.weeklyMinutes, resultsMinutes);
  const activeDaysCount = weeklyStudyDays.filter((d) => d.minutes > 0).length;
  const averageDailyMinutes =
    totalStudyMinutesWeek > 0 ? Math.round(totalStudyMinutesWeek / Math.max(1, activeDaysCount || 7)) : 0;

  // 3. Grafik Perkembangan Nilai (kronologis dari hasil kuis/evaluasi/ujian)
  const progressTrend: ParentProgressTrendPoint[] = childResults.slice(-12).map((r, idx) => ({
    id: r.resultId || `pt-${idx}`,
    label: formatShortDateId(r.createdAtMs).replace(/\s\d{4}$/, ''),
    fullDate: formatShortDateId(r.createdAtMs),
    score: Math.round(r.finalScore),
    subjectName: r.subjectName,
    modeLabel: formatModeFriendly(r.mode),
  }));

  // 4. Materi yang Sudah Dikuasai vs Belum Dikuasai (dari diagnosis & subchapterScores nyata)
  const masteredTopics: ParentTopicItem[] = [];
  const unmasteredTopics: ParentTopicItem[] = [];
  const seenKeys = new Set<string>();

  if (diagnosis && diagnosis.submaterialDiagnoses.length > 0) {
    for (const item of diagnosis.submaterialDiagnoses) {
      const key = `${item.subjectName}::${item.chapterTitle}::${item.subchapterTitle}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);

      const entry: ParentTopicItem = {
        id: key,
        subjectName: item.subjectName,
        chapterTitle: item.chapterTitle,
        topicTitle: item.subchapterTitle,
        score: Math.round(item.score),
        note:
          item.category === 'mastered'
            ? `Sudah paham dengan baik (${item.correctCount} dari ${item.totalQuestions} soal benar).`
            : `Masih perlu latihan santai (${item.correctCount} dari ${item.totalQuestions} soal benar).`,
      };

      if (item.category === 'mastered' || item.score >= 85) {
        masteredTopics.push(entry);
      } else {
        unmasteredTopics.push(entry);
      }
    }
  } else {
    // Agregasi langsung dari subchapterScores pada assessment_results
    const topicAgg = new Map<
      string,
      {
        subjectName: string;
        chapterTitle: string;
        topicTitle: string;
        correct: number;
        total: number;
        scoreSum: number;
        count: number;
      }
    >();

    for (const res of childResults) {
      if (res.subchapterScores.length > 0) {
        for (const sub of res.subchapterScores) {
          const key = `${res.subjectName}::${sub.chapterTitle}::${sub.subchapterTitle}`;
          const prev = topicAgg.get(key) ?? {
            subjectName: res.subjectName,
            chapterTitle: sub.chapterTitle,
            topicTitle: sub.subchapterTitle,
            correct: 0,
            total: 0,
            scoreSum: 0,
            count: 0,
          };
          prev.correct += sub.correctCount;
          prev.total += sub.totalQuestions;
          prev.scoreSum += sub.score;
          prev.count += 1;
          topicAgg.set(key, prev);
        }
      } else {
        const key = `${res.subjectName}::${res.chapterTitle}::${res.chapterTitle}`;
        const prev = topicAgg.get(key) ?? {
          subjectName: res.subjectName,
          chapterTitle: res.chapterTitle,
          topicTitle: res.chapterTitle,
          correct: 0,
          total: 0,
          scoreSum: 0,
          count: 0,
        };
        prev.correct += res.correctCount;
        prev.total += res.totalQuestions;
        prev.scoreSum += res.finalScore;
        prev.count += 1;
        topicAgg.set(key, prev);
      }
    }

    for (const [key, agg] of topicAgg.entries()) {
      const avgScore = Math.round(agg.scoreSum / Math.max(1, agg.count));
      const entry: ParentTopicItem = {
        id: key,
        subjectName: agg.subjectName,
        chapterTitle: agg.chapterTitle,
        topicTitle: agg.topicTitle,
        score: avgScore,
        note:
          avgScore >= passingScore
            ? `Ananda menjawab ${agg.correct} dari ${agg.total} soal dengan benar.`
            : `Perlu diulang pelan-pelan bersama di rumah (${agg.correct}/${agg.total} soal benar).`,
      };
      if (avgScore >= passingScore) {
        masteredTopics.push(entry);
      } else {
        unmasteredTopics.push(entry);
      }
    }
  }

  masteredTopics.sort((a, b) => b.score - a.score);
  unmasteredTopics.sort((a, b) => a.score - b.score);

  // 5. Riwayat Belajar gabungan (terbaru di atas)
  const historyFromResults: ParentLearningHistoryItem[] = childResults.map((r) => ({
    id: `res-${r.resultId}`,
    dateLabel: formatShortDateId(r.createdAtMs),
    timestampMs: r.createdAtMs,
    subjectId: r.subjectId,
    subjectName: r.subjectName,
    title: r.chapterTitle,
    kindLabel: formatModeFriendly(r.mode),
    score: Math.round(r.finalScore),
    scoreText: `Nilai ${Math.round(r.finalScore)}`,
    durationMinutes: Math.max(1, Math.round(r.durationSeconds / 60)),
    note: `${r.correctCount} dari ${r.totalQuestions} soal dijawab benar`,
  }));

  const historyFromActivities: ParentLearningHistoryItem[] = activities.map((act, idx) => ({
    id: `act-${act.id}-${idx}`,
    dateLabel: act.timeAgo,
    timestampMs: Date.now() - (idx + 1) * 1000,
    subjectId: act.subjectId,
    subjectName: act.subjectName,
    title: act.title,
    kindLabel: act.activityType === 'Materi' ? 'Membaca Materi' : act.activityType === 'Misi' ? 'Misi Belajar' : 'Latihan Kuis',
    score: null,
    scoreText: act.scoreLabel,
    durationMinutes: 10,
    note: act.starsEarned > 0 ? `Meraih ${act.starsEarned} bintang belajar` : 'Aktivitas belajar tersimpan',
  }));

  const learningHistory = [
    ...historyFromResults.sort((a, b) => b.timestampMs - a.timestampMs),
    ...historyFromActivities,
  ];

  // 6. Mata pelajaran paling unggul & yang perlu perhatian + tips hangat tanpa istilah teknis
  const sortedScored = [...scoredSubjects].sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  const strongSubjectName = sortedScored[0]?.name ?? null;
  const focusSubjectName =
    sortedScored.length > 1 ? sortedScored[sortedScored.length - 1].name : sortedScored[0]?.name ?? null;

  let friendlySummary: string;
  if (overallAverageScore === null && activities.length === 0) {
    friendlySummary = `${child.name} sudah terhubung. Setelah ananda mulai membaca materi atau mengerjakan latihan, nilai dan perkembangannya akan langsung terlihat di sini.`;
  } else if (overallAverageScore !== null && overallAverageScore >= 85) {
    friendlySummary = `${child.name} menunjukkan hasil belajar yang sangat baik${strongSubjectName ? `, terutama di pelajaran ${strongSubjectName}` : ''}. Terus beri pujian atas semangat belajarnya di rumah.`;
  } else if (overallAverageScore !== null && overallAverageScore >= passingScore) {
    friendlySummary = `Perkembangan belajar ${child.name} sudah baik dan stabil${focusSubjectName && focusSubjectName !== strongSubjectName ? `. Latihan singkat di pelajaran ${focusSubjectName} akan membuatnya makin percaya diri.` : '.'}`;
  } else {
    friendlySummary = `${child.name} sedang dalam proses memahami beberapa materi baru. Dampingi dengan suasana santai 10–15 menit sehari agar ananda tetap senang belajar.`;
  }

  const homeGuidanceTips: string[] = [];
  if (unmasteredTopics.length > 0) {
    const first = unmasteredTopics[0];
    homeGuidanceTips.push(
      `Ulangi materi "${first.topicTitle}" (${first.subjectName}) bersama selama 10–15 menit dengan contoh benda di sekitar rumah.`
    );
  }
  if (masteredTopics.length > 0) {
    const best = masteredTopics[0];
    homeGuidanceTips.push(
      `Beri apresiasi karena ${child.name} sudah menguasai "${best.topicTitle}" (${best.subjectName}).`
    );
  }
  if (totalStudyMinutesWeek < 30) {
    homeGuidanceTips.push(
      `Ajak ${child.name} menjadwalkan waktu belajar singkat yang rutin setiap sore sesuai batas waktu layar (${child.dailyLimitMinutes} menit/hari).`
    );
  } else {
    homeGuidanceTips.push(
      `Durasi belajar minggu ini mencapai ${formatDurationFriendly(totalStudyMinutesWeek)}. Pastikan ananda juga cukup beristirahat setelah belajar.`
    );
  }

  return {
    subjectOverview,
    overallAverageScore,
    overallMasteryPercent,
    totalCompletedAssessments: childResults.length,
    totalStudyMinutesWeek,
    averageDailyMinutes,
    weeklyStudyDays,
    progressTrend,
    masteredTopics,
    unmasteredTopics,
    learningHistory,
    recentActivities: activities.slice(0, 10),
    strongSubjectName,
    focusSubjectName,
    friendlySummary,
    homeGuidanceTips,
  };
}

// =========================================================================
// TEACHER DASHBOARD PURE ANALYTICS, FILTERS & REPORTS (DB-DRIVEN)
// =========================================================================

export interface TeacherClassStatItem {
  classCode: string;
  grade: number;
  studentCount: number;
  averageScore: number | null;
  highestScore: number | null;
  lowestScore: number | null;
  passingRatePercent: number | null;
  averageMasteryPercent: number;
  assessmentsCount: number;
  needSupportCount: number;
}

export interface TeacherStudentScoreRow {
  student: TeacherStudentItem;
  filteredAverageScore: number | null;
  highestScore: number | null;
  lowestScore: number | null;
  assessmentsCount: number;
  masteryPercent: number;
  status: 'Unggul' | 'Stabil' | 'Perlu Bimbingan' | 'Belum Ada Nilai';
  weakestTopic: string;
  strongestSubject: string;
  lastActivityDate: string;
}

export interface TeacherComparisonBar {
  id: string;
  label: string;
  sublabel: string;
  score: number;
  secondaryValue?: number;
  count: number;
}

export interface TeacherTrendPoint {
  label: string;
  averageScore: number;
  assessmentsCount: number;
}

export interface DifficultTopicInsight {
  id: string;
  subjectId: string;
  subjectName: string;
  chapterTitle: string;
  subchapterTitle: string;
  averageScore: number;
  attemptsCount: number;
  studentsStrugglingCount: number;
  errorRatePercent: number;
}

export interface ErrorPatternAggregate {
  type: string;
  label: string;
  totalCount: number;
  affectedStudents: number;
}

export interface TeacherFilteredDataset {
  availableClasses: string[];
  availableChapters: string[];
  filteredStudents: TeacherStudentItem[];
  filteredResults: AssessmentResultRecord[];
  filteredMaterials: LearningMaterialRecord[];
  filteredQuestions: AssessmentQuestionRecord[];
  filteredSchedules: ExamScheduleRecord[];
  classStats: TeacherClassStatItem[];
  studentRows: TeacherStudentScoreRow[];
  overallSummary: {
    totalClasses: number;
    totalStudents: number;
    averageScore: number | null;
    highestScore: number | null;
    lowestScore: number | null;
    passingRatePercent: number | null;
    averageMasteryPercent: number;
    totalAssessments: number;
    needSupportCount: number;
  };
  studentComparisons: TeacherComparisonBar[];
  classComparisons: TeacherComparisonBar[];
  subjectComparisons: TeacherComparisonBar[];
  progressTrend: TeacherTrendPoint[];
  difficultTopics: DifficultTopicInsight[];
  studentsNeedingSupport: TeacherStudentScoreRow[];
  errorPatterns: ErrorPatternAggregate[];
}

export function extractGradeFromClassCode(classCode: string): number {
  const num = Number(classCode.replace(/\D/g, ''));
  return Number.isFinite(num) && num >= 1 && num <= 6 ? num : 4;
}

export function computeTeacherDashboardAnalytics(params: {
  assignedClasses: string[];
  students: TeacherStudentItem[];
  results: AssessmentResultRecord[];
  diagnoses: Record<string, LearningDiagnosisRecord>;
  materials: LearningMaterialRecord[];
  questions: AssessmentQuestionRecord[];
  examSchedules: ExamScheduleRecord[];
  subjectsCatalog: SubjectData[];
  filters: TeacherDashboardFilters;
  passingScore?: number;
  nowMs?: number;
}): TeacherFilteredDataset {
  const {
    assignedClasses,
    students,
    results,
    diagnoses,
    materials,
    questions,
    examSchedules,
    subjectsCatalog,
    filters,
    passingScore = 75,
    nowMs = Date.now(),
  } = params;

  const classSet = new Set<string>(assignedClasses.map((c) => c.toUpperCase()));
  for (const s of students) {
    if (s.classCode) classSet.add(s.classCode.toUpperCase());
  }
  const availableClasses = Array.from(classSet).sort();

  // Filter siswa berdasarkan kelas & pilihan siswa
  const classFilteredStudents =
    filters.classCode === 'all'
      ? students
      : students.filter((s) => s.classCode.toUpperCase() === filters.classCode.toUpperCase());

  const filteredStudents =
    filters.studentId === 'all'
      ? classFilteredStudents
      : classFilteredStudents.filter((s) => s.id === filters.studentId);

  const allowedStudentIds = new Set(filteredStudents.map((s) => s.id));
  const allowedGrades = new Set(
    (filters.classCode === 'all' ? availableClasses : [filters.classCode]).map(extractGradeFromClassCode)
  );

  // Kumpulkan daftar bab yang tersedia sebelum filter bab (mengikuti kelas/mapel aktif)
  const chapterSet = new Set<string>();
  for (const r of results) {
    if (filters.classCode !== 'all' && r.classCode.toUpperCase() !== filters.classCode.toUpperCase()) continue;
    if (filters.subjectId !== 'all' && r.subjectId !== filters.subjectId) continue;
    if (r.chapterTitle.trim()) chapterSet.add(r.chapterTitle.trim());
  }
  for (const m of materials) {
    if (allowedGrades.size > 0 && !allowedGrades.has(m.grade)) continue;
    if (filters.subjectId !== 'all' && m.subjectId !== filters.subjectId) continue;
    if (m.chapterTitle.trim()) chapterSet.add(m.chapterTitle.trim());
  }
  for (const q of questions) {
    if (allowedGrades.size > 0 && !allowedGrades.has(q.grade)) continue;
    if (filters.subjectId !== 'all' && q.subjectId !== filters.subjectId) continue;
    if (q.chapterTitle.trim()) chapterSet.add(q.chapterTitle.trim());
  }
  const availableChapters = Array.from(chapterSet).sort((a, b) => a.localeCompare(b, 'id'));

  // Filter assessment_results dengan SEMUA 5 filter (kelas, siswa, mapel, bab, periode)
  const filteredResults = results
    .filter((r) => {
      if (filters.classCode !== 'all' && r.classCode.toUpperCase() !== filters.classCode.toUpperCase()) {
        return false;
      }
      if (filters.studentId !== 'all' && r.studentId !== filters.studentId) {
        return false;
      }
      if (filters.subjectId !== 'all' && r.subjectId !== filters.subjectId) {
        return false;
      }
      if (filters.chapterTitle !== 'all' && r.chapterTitle.trim() !== filters.chapterTitle) {
        return false;
      }
      if (!isTimestampWithinPeriod(r.createdAtMs, filters.period, nowMs)) {
        return false;
      }
      return true;
    })
    .sort((a, b) => b.createdAtMs - a.createdAtMs);

  // Filter materi, bank soal, dan jadwal ujian
  const filteredMaterials = materials.filter((m) => {
    if (allowedGrades.size > 0 && !allowedGrades.has(m.grade)) return false;
    if (filters.subjectId !== 'all' && m.subjectId !== filters.subjectId) return false;
    if (filters.chapterTitle !== 'all' && m.chapterTitle.trim() !== filters.chapterTitle) return false;
    return true;
  });

  const filteredQuestions = questions.filter((q) => {
    if (allowedGrades.size > 0 && !allowedGrades.has(q.grade)) return false;
    if (filters.subjectId !== 'all' && q.subjectId !== filters.subjectId) return false;
    if (filters.chapterTitle !== 'all' && q.chapterTitle.trim() !== filters.chapterTitle) return false;
    return true;
  });

  const filteredSchedules = examSchedules
    .filter((sc) => {
      if (filters.classCode !== 'all' && sc.classCode.toUpperCase() !== filters.classCode.toUpperCase()) {
        return false;
      }
      if (filters.subjectId !== 'all' && sc.subjectId !== filters.subjectId) return false;
      if (filters.chapterTitle !== 'all' && sc.chapterTitle.trim() !== filters.chapterTitle) return false;
      return true;
    })
    .sort((a, b) => `${a.examDate} ${a.startTime}`.localeCompare(`${b.examDate} ${b.startTime}`));

  // Baris detail per siswa
  const studentRows: TeacherStudentScoreRow[] = filteredStudents.map((stu) => {
    const stuResults = filteredResults.filter((r) => r.studentId === stu.id);
    const diag = diagnoses[stu.id];

    let filteredAverageScore: number | null = null;
    let highestScore: number | null = null;
    let lowestScore: number | null = null;

    if (stuResults.length > 0) {
      const scores = stuResults.map((r) => Math.round(r.finalScore));
      filteredAverageScore = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
      highestScore = Math.max(...scores);
      lowestScore = Math.min(...scores);
    } else if (
      filters.subjectId === 'all' &&
      filters.chapterTitle === 'all' &&
      filters.period === 'all' &&
      stu.averageScore > 0
    ) {
      filteredAverageScore = Math.round(stu.averageScore);
      highestScore = filteredAverageScore;
      lowestScore = filteredAverageScore;
    } else if (
      filters.subjectId !== 'all' &&
      filters.chapterTitle === 'all' &&
      filters.period === 'all' &&
      stu.subjectScores?.[filters.subjectId]?.score
    ) {
      filteredAverageScore = Math.round(stu.subjectScores[filters.subjectId].score);
      highestScore = filteredAverageScore;
      lowestScore = filteredAverageScore;
    }

    const masteryPercent =
      filters.subjectId !== 'all' && stu.subjectScores?.[filters.subjectId]
        ? Math.round(stu.subjectScores[filters.subjectId].mastery)
        : stuResults.length > 0
          ? Math.max(stu.masteryPercent, filteredAverageScore ?? 0)
          : stu.masteryPercent;

    let status: TeacherStudentScoreRow['status'];
    if (filteredAverageScore === null) {
      status = 'Belum Ada Nilai';
    } else if (filteredAverageScore >= 88) {
      status = 'Unggul';
    } else if (filteredAverageScore >= passingScore) {
      status = 'Stabil';
    } else {
      status = 'Perlu Bimbingan';
    }

    // Topik terlemah & mapel terkuat dari data nyata
    let weakestTopic = stu.focusTopic || 'Belum ada data evaluasi';
    if (diag && diag.submaterialDiagnoses.length > 0) {
      const weakest = [...diag.submaterialDiagnoses].sort((a, b) => a.score - b.score)[0];
      if (weakest) {
        weakestTopic = `${weakest.subjectName}: ${weakest.subchapterTitle} (${Math.round(weakest.score)})`;
      }
    } else if (stuResults.length > 0) {
      const lowestRes = [...stuResults].sort((a, b) => a.finalScore - b.finalScore)[0];
      weakestTopic = `${lowestRes.subjectName}: ${lowestRes.chapterTitle} (${Math.round(lowestRes.finalScore)})`;
    }

    let strongestSubject = '-';
    if (stuResults.length > 0) {
      const bestRes = [...stuResults].sort((a, b) => b.finalScore - a.finalScore)[0];
      strongestSubject = `${bestRes.subjectName} (${Math.round(bestRes.finalScore)})`;
    } else if (stu.subjectScores) {
      const entries = Object.entries(stu.subjectScores).filter(([, v]) => v.score > 0);
      if (entries.length > 0) {
        entries.sort((a, b) => b[1].score - a[1].score);
        const subjMeta = subjectsCatalog.find((s) => s.id === entries[0][0]);
        strongestSubject = `${subjMeta?.name ?? entries[0][0]} (${Math.round(entries[0][1].score)})`;
      }
    }

    const latestMs = stuResults[0]?.createdAtMs ?? stu.updatedAtMs ?? 0;

    return {
      student: stu,
      filteredAverageScore,
      highestScore,
      lowestScore,
      assessmentsCount: stuResults.length,
      masteryPercent,
      status,
      weakestTopic,
      strongestSubject,
      lastActivityDate: latestMs > 0 ? formatShortDateId(latestMs) : 'Belum tercatat',
    };
  });

  // Statistik per kelas (hanya kelas yang aktif di filter)
  const targetClasses = filters.classCode === 'all' ? availableClasses : [filters.classCode.toUpperCase()];
  const classStats: TeacherClassStatItem[] = targetClasses.map((code) => {
    const rowsInClass = studentRows.filter((r) => r.student.classCode.toUpperCase() === code);
    const resInClass = filteredResults.filter((r) => r.classCode.toUpperCase() === code);
    const scoredRows = rowsInClass.filter((r) => r.filteredAverageScore !== null);

    const scorePool =
      resInClass.length > 0
        ? resInClass.map((r) => Math.round(r.finalScore))
        : scoredRows.map((r) => r.filteredAverageScore as number);

    const averageScore =
      scorePool.length > 0
        ? Math.round(scorePool.reduce((a, b) => a + b, 0) / scorePool.length)
        : null;
    const highestScore = scorePool.length > 0 ? Math.max(...scorePool) : null;
    const lowestScore = scorePool.length > 0 ? Math.min(...scorePool) : null;
    const passingRatePercent =
      scoredRows.length > 0
        ? Math.round(
            (scoredRows.filter((r) => (r.filteredAverageScore ?? 0) >= passingScore).length /
              scoredRows.length) *
              100
          )
        : null;
    const averageMasteryPercent =
      rowsInClass.length > 0
        ? Math.round(
            rowsInClass.reduce((sum, r) => sum + r.masteryPercent, 0) / rowsInClass.length
          )
        : 0;

    return {
      classCode: code,
      grade: extractGradeFromClassCode(code),
      studentCount: rowsInClass.length,
      averageScore,
      highestScore,
      lowestScore,
      passingRatePercent,
      averageMasteryPercent,
      assessmentsCount: resInClass.length,
      needSupportCount: rowsInClass.filter((r) => r.status === 'Perlu Bimbingan').length,
    };
  });

  // Ringkasan keseluruhan
  const scoredStudentRows = studentRows.filter((r) => r.filteredAverageScore !== null);
  const allScorePool =
    filteredResults.length > 0
      ? filteredResults.map((r) => Math.round(r.finalScore))
      : scoredStudentRows.map((r) => r.filteredAverageScore as number);

  const overallSummary = {
    totalClasses: targetClasses.length,
    totalStudents: filteredStudents.length,
    averageScore:
      allScorePool.length > 0
        ? Math.round(allScorePool.reduce((a, b) => a + b, 0) / allScorePool.length)
        : null,
    highestScore: allScorePool.length > 0 ? Math.max(...allScorePool) : null,
    lowestScore: allScorePool.length > 0 ? Math.min(...allScorePool) : null,
    passingRatePercent:
      scoredStudentRows.length > 0
        ? Math.round(
            (scoredStudentRows.filter((r) => (r.filteredAverageScore ?? 0) >= passingScore).length /
              scoredStudentRows.length) *
              100
          )
        : null,
    averageMasteryPercent:
      studentRows.length > 0
        ? Math.round(studentRows.reduce((sum, r) => sum + r.masteryPercent, 0) / studentRows.length)
        : 0,
    totalAssessments: filteredResults.length,
    needSupportCount: studentRows.filter((r) => r.status === 'Perlu Bimbingan').length,
  };

  // Grafik Perbandingan: Antar Siswa, Antar Kelas, Antar Mapel, dan Tren Waktu
  const studentComparisons: TeacherComparisonBar[] = scoredStudentRows
    .map((row) => ({
      id: row.student.id,
      label: row.student.name,
      sublabel: `Kelas ${row.student.classCode}`,
      score: row.filteredAverageScore ?? 0,
      secondaryValue: row.masteryPercent,
      count: row.assessmentsCount,
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 12);

  const classComparisons: TeacherComparisonBar[] = classStats
    .filter((cs) => cs.averageScore !== null)
    .map((cs) => ({
      id: cs.classCode,
      label: `Kelas ${cs.classCode}`,
      sublabel: `${cs.studentCount} siswa`,
      score: cs.averageScore ?? 0,
      secondaryValue: cs.averageMasteryPercent,
      count: cs.assessmentsCount,
    }));

  const subjectComparisons: TeacherComparisonBar[] = subjectsCatalog
    .map((subj) => {
      const resForSubj = filteredResults.filter((r) => r.subjectId === subj.id);
      if (resForSubj.length === 0) return null;
      const avg = Math.round(
        resForSubj.reduce((sum, r) => sum + r.finalScore, 0) / resForSubj.length
      );
      return {
        id: subj.id,
        label: subj.name,
        sublabel: `${resForSubj.length} pengerjaan`,
        score: avg,
        count: resForSubj.length,
      };
    })
    .filter((item): item is TeacherComparisonBar => item !== null)
    .sort((a, b) => b.score - a.score);

  // Tren rata-rata kelas per tanggal (kronologis)
  const trendMap = new Map<string, { label: string; sortKey: number; total: number; count: number }>();
  for (const r of [...filteredResults].sort((a, b) => a.createdAtMs - b.createdAtMs)) {
    const d = new Date(r.createdAtMs);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const existing = trendMap.get(key) ?? {
      label: formatShortDateId(r.createdAtMs).replace(/\s\d{4}$/, ''),
      sortKey: r.createdAtMs,
      total: 0,
      count: 0,
    };
    existing.total += r.finalScore;
    existing.count += 1;
    trendMap.set(key, existing);
  }
  const progressTrend: TeacherTrendPoint[] = Array.from(trendMap.values())
    .sort((a, b) => a.sortKey - b.sortKey)
    .slice(-12)
    .map((pt) => ({
      label: pt.label,
      averageScore: Math.round(pt.total / Math.max(1, pt.count)),
      assessmentsCount: pt.count,
    }));

  // Analisis Kesulitan Siswa (Topik paling sulit + pola kesalahan + siswa perlu bimbingan)
  const topicDifficultyMap = new Map<
    string,
    {
      subjectId: string;
      subjectName: string;
      chapterTitle: string;
      subchapterTitle: string;
      scoreSum: number;
      attemptsCount: number;
      strugglingStudentIds: Set<string>;
      incorrectTotal: number;
      questionsTotal: number;
    }
  >();

  for (const res of filteredResults) {
    const items =
      res.subchapterScores.length > 0
        ? res.subchapterScores
        : [
            {
              chapterTitle: res.chapterTitle,
              subchapterTitle: res.chapterTitle,
              totalQuestions: res.totalQuestions,
              correctCount: res.correctCount,
              incorrectCount: res.incorrectCount + res.unansweredCount,
              unansweredCount: res.unansweredCount,
              pendingEssayCount: res.pendingEssayCount,
              earnedWeight: res.earnedWeight,
              totalWeight: res.totalWeight,
              score: res.finalScore,
            },
          ];

    for (const sub of items) {
      const key = `${res.subjectId}::${sub.chapterTitle}::${sub.subchapterTitle}`;
      const agg = topicDifficultyMap.get(key) ?? {
        subjectId: res.subjectId,
        subjectName: res.subjectName,
        chapterTitle: sub.chapterTitle,
        subchapterTitle: sub.subchapterTitle,
        scoreSum: 0,
        attemptsCount: 0,
        strugglingStudentIds: new Set<string>(),
        incorrectTotal: 0,
        questionsTotal: 0,
      };
      agg.scoreSum += sub.score;
      agg.attemptsCount += 1;
      if (sub.score < passingScore) {
        agg.strugglingStudentIds.add(res.studentId);
      }
      agg.incorrectTotal += sub.incorrectCount + sub.unansweredCount;
      agg.questionsTotal += Math.max(1, sub.totalQuestions);
      topicDifficultyMap.set(key, agg);
    }
  }

  const difficultTopics: DifficultTopicInsight[] = Array.from(topicDifficultyMap.entries())
    .map(([id, agg]) => ({
      id,
      subjectId: agg.subjectId,
      subjectName: agg.subjectName,
      chapterTitle: agg.chapterTitle,
      subchapterTitle: agg.subchapterTitle,
      averageScore: Math.round(agg.scoreSum / Math.max(1, agg.attemptsCount)),
      attemptsCount: agg.attemptsCount,
      studentsStrugglingCount: agg.strugglingStudentIds.size,
      errorRatePercent: Math.round((agg.incorrectTotal / Math.max(1, agg.questionsTotal)) * 100),
    }))
    .sort((a, b) => a.averageScore - b.averageScore)
    .slice(0, 10);

  // Agregasi pola kesalahan dari learning_diagnoses siswa tersaring
  const errorMap = new Map<string, { label: string; totalCount: number; studentIds: Set<string> }>();
  for (const sid of allowedStudentIds) {
    const diag = diagnoses[sid];
    if (!diag) continue;
    for (const ep of diag.errorPatterns) {
      const cur = errorMap.get(ep.type) ?? {
        label: ep.label,
        totalCount: 0,
        studentIds: new Set<string>(),
      };
      cur.totalCount += ep.count;
      cur.studentIds.add(sid);
      errorMap.set(ep.type, cur);
    }
  }
  const errorPatterns: ErrorPatternAggregate[] = Array.from(errorMap.entries())
    .map(([type, val]) => ({
      type,
      label: val.label,
      totalCount: val.totalCount,
      affectedStudents: val.studentIds.size,
    }))
    .sort((a, b) => b.totalCount - a.totalCount);

  const studentsNeedingSupport = studentRows
    .filter((r) => r.status === 'Perlu Bimbingan')
    .sort((a, b) => (a.filteredAverageScore ?? 0) - (b.filteredAverageScore ?? 0));

  return {
    availableClasses,
    availableChapters,
    filteredStudents,
    filteredResults,
    filteredMaterials,
    filteredQuestions,
    filteredSchedules,
    classStats,
    studentRows,
    overallSummary,
    studentComparisons,
    classComparisons,
    subjectComparisons,
    progressTrend,
    difficultTopics,
    studentsNeedingSupport,
    errorPatterns,
  };
}

// =========================================================================
// INDIVIDUAL & WHOLE-CLASS REPORT BUILDERS + CSV EXPORTER
// =========================================================================

export interface IndividualStudentReport {
  generatedAtLabel: string;
  studentId: string;
  studentName: string;
  classCode: string;
  grade: number;
  periodLabel: string;
  averageScore: number | null;
  masteryPercent: number;
  totalAssessments: number;
  status: string;
  subjectBreakdown: {
    subjectName: string;
    averageScore: number | null;
    attemptsCount: number;
    predicate: string;
  }[];
  masteredTopics: string[];
  topicsToReview: string[];
  recentAssessments: {
    date: string;
    subjectName: string;
    chapterTitle: string;
    mode: string;
    score: number;
    predicate: string;
  }[];
  teacherRecommendation: string;
}

export interface WholeClassReport {
  generatedAtLabel: string;
  classScopeLabel: string;
  periodLabel: string;
  subjectScopeLabel: string;
  totalStudents: number;
  totalAssessments: number;
  classAverageScore: number | null;
  highestScore: number | null;
  lowestScore: number | null;
  passingRatePercent: number | null;
  needSupportCount: number;
  studentSummaries: {
    studentName: string;
    classCode: string;
    averageScore: number | null;
    masteryPercent: number;
    assessmentsCount: number;
    status: string;
    weakestTopic: string;
  }[];
  hardestTopics: {
    subjectName: string;
    topic: string;
    averageScore: number;
    strugglingCount: number;
  }[];
}

export function getPeriodLabelId(period: DashboardTimePeriod): string {
  switch (period) {
    case '7d':
      return '7 Hari Terakhir';
    case '30d':
      return '30 Hari Terakhir';
    case '90d':
      return '90 Hari Terakhir (Semester)';
    default:
      return 'Semua Waktu';
  }
}

export function buildIndividualStudentReport(params: {
  studentRow: TeacherStudentScoreRow;
  results: AssessmentResultRecord[];
  diagnosis?: LearningDiagnosisRecord | null;
  subjectsCatalog: SubjectData[];
  period: DashboardTimePeriod;
  passingScore?: number;
  nowMs?: number;
}): IndividualStudentReport {
  const { studentRow, results, diagnosis, subjectsCatalog, period, passingScore = 75, nowMs = Date.now() } = params;
  const stuResults = results
    .filter((r) => r.studentId === studentRow.student.id)
    .sort((a, b) => b.createdAtMs - a.createdAtMs);

  const subjectBreakdown = subjectsCatalog.map((subj) => {
    const items = stuResults.filter((r) => r.subjectId === subj.id);
    const avg =
      items.length > 0
        ? Math.round(items.reduce((sum, r) => sum + r.finalScore, 0) / items.length)
        : null;
    return {
      subjectName: subj.name,
      averageScore: avg,
      attemptsCount: items.length,
      predicate: getParentFriendlyLevelLabel(avg).label,
    };
  });

  const masteredTopics: string[] = [];
  const topicsToReview: string[] = [];

  if (diagnosis && diagnosis.submaterialDiagnoses.length > 0) {
    for (const item of diagnosis.submaterialDiagnoses) {
      const label = `${item.subjectName} — ${item.subchapterTitle} (${Math.round(item.score)})`;
      if (item.category === 'mastered' || item.score >= passingScore) {
        masteredTopics.push(label);
      } else {
        topicsToReview.push(label);
      }
    }
  } else {
    for (const r of stuResults) {
      const label = `${r.subjectName} — ${r.chapterTitle} (${Math.round(r.finalScore)})`;
      if (r.finalScore >= passingScore) masteredTopics.push(label);
      else topicsToReview.push(label);
    }
  }

  const teacherRecommendation =
    topicsToReview.length > 0
      ? `Berikan latihan penguatan terarah pada topik: ${topicsToReview.slice(0, 2).join('; ')}.`
      : studentRow.filteredAverageScore !== null
        ? `${studentRow.student.name} menunjukkan capaian yang baik; dapat diberikan soal pengayaan.`
        : `Ajak ${studentRow.student.name} menyelesaikan evaluasi awal agar profil capaian belajar tercatat lengkap.`;

  return {
    generatedAtLabel: formatShortDateId(nowMs),
    studentId: studentRow.student.id,
    studentName: studentRow.student.name,
    classCode: studentRow.student.classCode,
    grade: studentRow.student.grade ?? extractGradeFromClassCode(studentRow.student.classCode),
    periodLabel: getPeriodLabelId(period),
    averageScore: studentRow.filteredAverageScore,
    masteryPercent: studentRow.masteryPercent,
    totalAssessments: stuResults.length,
    status: studentRow.status,
    subjectBreakdown,
    masteredTopics: Array.from(new Set(masteredTopics)).slice(0, 8),
    topicsToReview: Array.from(new Set(topicsToReview)).slice(0, 8),
    recentAssessments: stuResults.slice(0, 12).map((r) => ({
      date: formatShortDateId(r.createdAtMs),
      subjectName: r.subjectName,
      chapterTitle: r.chapterTitle,
      mode: formatModeFriendly(r.mode),
      score: Math.round(r.finalScore),
      predicate: r.predicate,
    })),
    teacherRecommendation,
  };
}

export function buildWholeClassReport(params: {
  dataset: TeacherFilteredDataset;
  filters: TeacherDashboardFilters;
  subjectsCatalog: SubjectData[];
  nowMs?: number;
}): WholeClassReport {
  const { dataset, filters, subjectsCatalog, nowMs = Date.now() } = params;
  const subjName =
    filters.subjectId === 'all'
      ? 'Semua Mata Pelajaran'
      : subjectsCatalog.find((s) => s.id === filters.subjectId)?.name ?? filters.subjectId;

  return {
    generatedAtLabel: formatShortDateId(nowMs),
    classScopeLabel:
      filters.classCode === 'all'
        ? `Seluruh Kelas (${dataset.availableClasses.join(', ') || '-'})`
        : `Kelas ${filters.classCode}`,
    periodLabel: getPeriodLabelId(filters.period),
    subjectScopeLabel:
      filters.chapterTitle === 'all' ? subjName : `${subjName} · ${filters.chapterTitle}`,
    totalStudents: dataset.overallSummary.totalStudents,
    totalAssessments: dataset.overallSummary.totalAssessments,
    classAverageScore: dataset.overallSummary.averageScore,
    highestScore: dataset.overallSummary.highestScore,
    lowestScore: dataset.overallSummary.lowestScore,
    passingRatePercent: dataset.overallSummary.passingRatePercent,
    needSupportCount: dataset.overallSummary.needSupportCount,
    studentSummaries: dataset.studentRows.map((r) => ({
      studentName: r.student.name,
      classCode: r.student.classCode,
      averageScore: r.filteredAverageScore,
      masteryPercent: r.masteryPercent,
      assessmentsCount: r.assessmentsCount,
      status: r.status,
      weakestTopic: r.weakestTopic,
    })),
    hardestTopics: dataset.difficultTopics.slice(0, 6).map((t) => ({
      subjectName: t.subjectName,
      topic: `${t.chapterTitle} — ${t.subchapterTitle}`,
      averageScore: t.averageScore,
      strugglingCount: t.studentsStrugglingCount,
    })),
  };
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  if (/[",\n\r]/.test(raw)) {
    return `"${raw.replace(/"/g, '""')}"`;
  }
  return raw;
}

export function formatWholeClassReportCsv(report: WholeClassReport): string {
  const header = [
    'Nama Siswa',
    'Kelas',
    'Rata-Rata Nilai',
    'Penguasaan (%)',
    'Jumlah Evaluasi',
    'Status',
    'Topik Perlu Bimbingan',
  ];
  const rows = report.studentSummaries.map((s) =>
    [
      s.studentName,
      s.classCode,
      s.averageScore ?? '-',
      s.masteryPercent,
      s.assessmentsCount,
      s.status,
      s.weakestTopic,
    ]
      .map(escapeCsvCell)
      .join(',')
  );
  return [header.join(','), ...rows].join('\n');
}

export function formatIndividualReportCsv(report: IndividualStudentReport): string {
  const header = ['Tanggal', 'Mata Pelajaran', 'Bab', 'Jenis', 'Nilai', 'Predikat'];
  const rows = report.recentAssessments.map((a) =>
    [a.date, a.subjectName, a.chapterTitle, a.mode, a.score, a.predicate]
      .map(escapeCsvCell)
      .join(',')
  );
  return [
    `Laporan Individual,${escapeCsvCell(report.studentName)},Kelas ${escapeCsvCell(report.classCode)},${escapeCsvCell(report.periodLabel)}`,
    header.join(','),
    ...rows,
  ].join('\n');
}
