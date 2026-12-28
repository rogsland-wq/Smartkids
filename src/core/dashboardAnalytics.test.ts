import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildIndividualStudentReport,
  buildParentDashboardAnalytics,
  buildWholeClassReport,
  computeTeacherDashboardAnalytics,
  formatIndividualReportCsv,
  formatWholeClassReportCsv,
} from './dashboardAnalytics';
import { INITIAL_SUBJECTS } from '../demo/demoData';
import type {
  AssessmentQuestionRecord,
  AssessmentResultRecord,
  ExamScheduleRecord,
  LearningMaterialRecord,
  ParentChildSummary,
  RecentActivity,
  TeacherStudentItem,
} from '../types/app';

const NOW_MS = Date.UTC(2026, 4, 20, 10, 0, 0);
const DAY_MS = 24 * 60 * 60 * 1000;

function makeResult(overrides: Partial<AssessmentResultRecord>): AssessmentResultRecord {
  return {
    resultId: 'res_1',
    sessionId: 'res_1',
    studentId: 'stu_1',
    studentName: 'Raka Pratama',
    classCode: '4A',
    subjectId: 'matematika',
    subjectName: 'Matematika',
    grade: 4,
    chapterTitle: 'Bab 1 Pecahan',
    subchapterTitles: ['Pecahan Senilai'],
    mode: 'evaluasi',
    resultPolicy: 'score-and-review',
    totalQuestions: 5,
    answeredCount: 5,
    correctCount: 4,
    incorrectCount: 1,
    unansweredCount: 0,
    pendingEssayCount: 0,
    earnedWeight: 80,
    totalWeight: 100,
    objectiveEarnedWeight: 80,
    objectiveTotalWeight: 100,
    objectiveScore: 80,
    finalScore: 80,
    accuracyPercent: 80,
    predicate: 'Baik',
    durationSeconds: 420,
    subchapterScores: [
      {
        chapterTitle: 'Bab 1 Pecahan',
        subchapterTitle: 'Pecahan Senilai',
        totalQuestions: 5,
        correctCount: 4,
        incorrectCount: 1,
        unansweredCount: 0,
        pendingEssayCount: 0,
        earnedWeight: 80,
        totalWeight: 100,
        score: 80,
      },
    ],
    answers: {},
    reviewStatus: 'auto_graded',
    createdAtMs: NOW_MS - 2 * DAY_MS,
    updatedAtMs: NOW_MS - 2 * DAY_MS,
    ...overrides,
  };
}

const SAMPLE_CHILD: ParentChildSummary = {
  id: 'stu_1',
  name: 'Raka Pratama',
  linkCode: 'SKA-RAKA-41',
  grade: 4,
  classCode: '4A',
  className: 'Kelas 4A · SD Nusantara Ceria',
  avatarId: 'explorer',
  academicAverage: 0,
  masteryPercent: 0,
  weeklyMinutes: 0,
  dailyLimitMinutes: 45,
  streakDays: 3,
  weeklyStudy: [
    { day: 'Sen', minutes: 20, xp: 60 },
    { day: 'Sel', minutes: 15, xp: 40 },
    { day: 'Rab', minutes: 0, xp: 0 },
    { day: 'Kam', minutes: 25, xp: 80 },
    { day: 'Jum', minutes: 0, xp: 0 },
    { day: 'Sab', minutes: 0, xp: 0 },
    { day: 'Min', minutes: 0, xp: 0 },
  ],
  strongSubject: '',
  focusSubject: '',
  parentTip: '',
  subjectScores: [],
  recentNotes: [],
};

test('Parent analytics handles empty database child without fabricating demo scores', () => {
  const emptyChild: ParentChildSummary = {
    ...SAMPLE_CHILD,
    weeklyStudy: [
      { day: 'Sen', minutes: 0, xp: 0 },
      { day: 'Sel', minutes: 0, xp: 0 },
      { day: 'Rab', minutes: 0, xp: 0 },
      { day: 'Kam', minutes: 0, xp: 0 },
      { day: 'Jum', minutes: 0, xp: 0 },
      { day: 'Sab', minutes: 0, xp: 0 },
      { day: 'Min', minutes: 0, xp: 0 },
    ],
  };

  const analytics = buildParentDashboardAnalytics({
    child: emptyChild,
    results: [],
    activities: [],
    subjectsCatalog: INITIAL_SUBJECTS,
  });

  assert.equal(analytics.overallAverageScore, null);
  assert.equal(analytics.totalCompletedAssessments, 0);
  assert.equal(analytics.totalStudyMinutesWeek, 0);
  assert.equal(analytics.masteredTopics.length, 0);
  assert.equal(analytics.unmasteredTopics.length, 0);
  assert.equal(analytics.subjectOverview.length, INITIAL_SUBJECTS.length);
  assert.ok(analytics.subjectOverview.every((s) => s.score === null && s.statusLabel === 'Belum ada nilai'));
});

test('Parent analytics partitions mastered vs unmastered topics and scopes strictly to childId', () => {
  const results: AssessmentResultRecord[] = [
    makeResult({
      resultId: 'r_good',
      studentId: 'stu_1',
      subjectId: 'matematika',
      subjectName: 'Matematika',
      chapterTitle: 'Bab 1 Pecahan',
      finalScore: 92,
      subchapterScores: [
        {
          chapterTitle: 'Bab 1 Pecahan',
          subchapterTitle: 'Pecahan Senilai',
          totalQuestions: 5,
          correctCount: 5,
          incorrectCount: 0,
          unansweredCount: 0,
          pendingEssayCount: 0,
          earnedWeight: 100,
          totalWeight: 100,
          score: 92,
        },
      ],
    }),
    makeResult({
      resultId: 'r_low',
      studentId: 'stu_1',
      subjectId: 'ipas',
      subjectName: 'IPAS',
      chapterTitle: 'Bab 2 Energi',
      finalScore: 55,
      subchapterScores: [
        {
          chapterTitle: 'Bab 2 Energi',
          subchapterTitle: 'Perubahan Energi',
          totalQuestions: 4,
          correctCount: 2,
          incorrectCount: 2,
          unansweredCount: 0,
          pendingEssayCount: 0,
          earnedWeight: 55,
          totalWeight: 100,
          score: 55,
        },
      ],
    }),
    // Unrelated student result must be ignored!
    makeResult({
      resultId: 'r_other_child',
      studentId: 'stu_other',
      subjectId: 'bahasa-inggris',
      subjectName: 'Bahasa Inggris',
      finalScore: 100,
    }),
  ];

  const activities: RecentActivity[] = [
    {
      id: 'a1',
      title: 'Selesai Kuis Pecahan Senilai',
      subjectId: 'matematika',
      subjectName: 'Matematika',
      activityType: 'Kuis',
      scoreLabel: 'Nilai 92',
      timeAgo: '1 jam lalu',
      starsEarned: 3,
    },
  ];

  const analytics = buildParentDashboardAnalytics({
    child: SAMPLE_CHILD,
    results,
    activities,
    subjectsCatalog: INITIAL_SUBJECTS,
  });

  assert.equal(analytics.totalCompletedAssessments, 2);
  assert.equal(analytics.overallAverageScore, 74); // Math.round((92 + 55)/2)
  assert.equal(analytics.totalStudyMinutesWeek, 60);
  assert.equal(analytics.masteredTopics.length, 1);
  assert.equal(analytics.masteredTopics[0].topicTitle, 'Pecahan Senilai');
  assert.equal(analytics.unmasteredTopics.length, 1);
  assert.equal(analytics.unmasteredTopics[0].topicTitle, 'Perubahan Energi');
  assert.equal(analytics.strongSubjectName, 'Matematika');
  assert.equal(analytics.focusSubjectName, 'IPAS');
  assert.equal(analytics.progressTrend.length, 2);
  assert.equal(analytics.recentActivities.length, 1);
});

test('Teacher analytics applies all 5 filters (class, student, subject, chapter, time period) accurately', () => {
  const students: TeacherStudentItem[] = [
    {
      id: 'stu_1',
      name: 'Raka Pratama',
      classCode: '4A',
      grade: 4,
      avatarId: 'explorer',
      averageScore: 88,
      masteryPercent: 85,
      completedMissions: 3,
      status: 'Unggul',
      focusTopic: 'IPAS',
    },
    {
      id: 'stu_2',
      name: 'Naila Putri',
      classCode: '4A',
      grade: 4,
      avatarId: 'scholar',
      averageScore: 62,
      masteryPercent: 58,
      completedMissions: 1,
      status: 'Perlu Bimbingan',
      focusTopic: 'Matematika',
    },
    {
      id: 'stu_3',
      name: 'Bima Sakti',
      classCode: '4B',
      grade: 4,
      avatarId: 'robot',
      averageScore: 79,
      masteryPercent: 75,
      completedMissions: 2,
      status: 'Stabil',
      focusTopic: 'Bahasa Inggris',
    },
  ];

  const results: AssessmentResultRecord[] = [
    makeResult({
      resultId: 'r1',
      studentId: 'stu_1',
      studentName: 'Raka Pratama',
      classCode: '4A',
      subjectId: 'matematika',
      subjectName: 'Matematika',
      chapterTitle: 'Bab 1 Pecahan',
      finalScore: 90,
      createdAtMs: NOW_MS - 3 * DAY_MS,
    }),
    makeResult({
      resultId: 'r2',
      studentId: 'stu_2',
      studentName: 'Naila Putri',
      classCode: '4A',
      subjectId: 'matematika',
      subjectName: 'Matematika',
      chapterTitle: 'Bab 1 Pecahan',
      finalScore: 58,
      subchapterScores: [
        {
          chapterTitle: 'Bab 1 Pecahan',
          subchapterTitle: 'Pecahan Senilai',
          totalQuestions: 5,
          correctCount: 2,
          incorrectCount: 3,
          unansweredCount: 0,
          pendingEssayCount: 0,
          earnedWeight: 58,
          totalWeight: 100,
          score: 58,
        },
      ],
      createdAtMs: NOW_MS - 5 * DAY_MS,
    }),
    makeResult({
      resultId: 'r3',
      studentId: 'stu_2',
      studentName: 'Naila Putri',
      classCode: '4A',
      subjectId: 'ipas',
      subjectName: 'IPAS',
      chapterTitle: 'Bab 2 Fotosintesis',
      finalScore: 65,
      createdAtMs: NOW_MS - 45 * DAY_MS, // outside 30d period!
    }),
    makeResult({
      resultId: 'r4',
      studentId: 'stu_3',
      studentName: 'Bima Sakti',
      classCode: '4B',
      subjectId: 'matematika',
      subjectName: 'Matematika',
      chapterTitle: 'Bab 1 Pecahan',
      finalScore: 82,
      createdAtMs: NOW_MS - 2 * DAY_MS,
    }),
  ];

  const schedules: ExamScheduleRecord[] = [
    {
      scheduleId: 'sch_1',
      teacherId: 't_1',
      teacherName: 'Bu Sari',
      classCode: '4A',
      grade: 4,
      subjectId: 'matematika',
      subjectName: 'Matematika',
      chapterTitle: 'Bab 1 Pecahan',
      title: 'Ujian Harian Pecahan',
      mode: 'ujian',
      examDate: '2026-05-25',
      startTime: '08:00',
      durationMinutes: 45,
      status: 'terjadwal',
      notes: 'Bawa alat tulis',
      createdAtMs: NOW_MS,
      updatedAtMs: NOW_MS,
    },
    {
      scheduleId: 'sch_2',
      teacherId: 't_1',
      teacherName: 'Bu Sari',
      classCode: '4B',
      grade: 4,
      subjectId: 'ipas',
      subjectName: 'IPAS',
      chapterTitle: 'Bab 2 Fotosintesis',
      title: 'Kuis IPAS',
      mode: 'kuis',
      examDate: '2026-05-26',
      startTime: '09:00',
      durationMinutes: 30,
      status: 'terjadwal',
      notes: '',
      createdAtMs: NOW_MS,
      updatedAtMs: NOW_MS,
    },
  ];

  const materials: LearningMaterialRecord[] = [];
  const questions: AssessmentQuestionRecord[] = [];

  // Filter: Class 4A + last 30 days + Matematika + Bab 1 Pecahan
  const filtered = computeTeacherDashboardAnalytics({
    assignedClasses: ['4A', '4B'],
    students,
    results,
    diagnoses: {},
    materials,
    questions,
    examSchedules: schedules,
    subjectsCatalog: INITIAL_SUBJECTS,
    filters: {
      classCode: '4A',
      studentId: 'all',
      subjectId: 'matematika',
      chapterTitle: 'Bab 1 Pecahan',
      period: '30d',
    },
    nowMs: NOW_MS,
  });

  assert.equal(filtered.filteredStudents.length, 2);
  assert.equal(filtered.filteredResults.length, 2);
  assert.equal(filtered.overallSummary.averageScore, 74); // (90+58)/2
  assert.equal(filtered.overallSummary.highestScore, 90);
  assert.equal(filtered.overallSummary.lowestScore, 58);
  assert.equal(filtered.overallSummary.passingRatePercent, 50); // 1 of 2 >= 75
  assert.equal(filtered.overallSummary.needSupportCount, 1);
  assert.equal(filtered.filteredSchedules.length, 1);
  assert.equal(filtered.filteredSchedules[0].scheduleId, 'sch_1');
  assert.equal(filtered.difficultTopics.length, 1);
  assert.equal(filtered.difficultTopics[0].studentsStrugglingCount, 1);

  // Build whole-class and individual reports + CSV
  const classReport = buildWholeClassReport({
    dataset: filtered,
    filters: {
      classCode: '4A',
      studentId: 'all',
      subjectId: 'matematika',
      chapterTitle: 'Bab 1 Pecahan',
      period: '30d',
    },
    subjectsCatalog: INITIAL_SUBJECTS,
    nowMs: NOW_MS,
  });
  assert.equal(classReport.totalStudents, 2);
  const classCsv = formatWholeClassReportCsv(classReport);
  assert.ok(classCsv.includes('Raka Pratama'));
  assert.ok(classCsv.includes('Naila Putri'));

  const nailaRow = filtered.studentRows.find((r) => r.student.id === 'stu_2');
  assert.ok(nailaRow);
  const indivReport = buildIndividualStudentReport({
    studentRow: nailaRow,
    results: filtered.filteredResults,
    subjectsCatalog: INITIAL_SUBJECTS,
    period: '30d',
    nowMs: NOW_MS,
  });
  assert.equal(indivReport.studentName, 'Naila Putri');
  assert.equal(indivReport.averageScore, 58);
  assert.equal(indivReport.topicsToReview.length, 1);
  const indivCsv = formatIndividualReportCsv(indivReport);
  assert.ok(indivCsv.includes('Naila Putri'));
  assert.ok(indivCsv.includes('Bab 1 Pecahan'));
});
