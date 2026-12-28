import assert from 'node:assert/strict';
import test from 'node:test';
import {
  INITIAL_ACTIVITIES,
  INITIAL_MISSIONS,
  INITIAL_STUDENT_PROFILE,
  INITIAL_SUBJECTS,
} from '../demo/demoData';
import {
  calculateAssessedAcademicSummary,
  createFreshStudentBadges,
  createFreshStudentMissions,
  createFreshStudentSubjects,
  createFreshWeeklyStudy,
  deriveStudentBadges,
  getAcademicScoreBadge,
  getContinueLearningTarget,
  getNextMaterialRecommendation,
  getQuickChallengeTarget,
  hasStudentStartedLearning,
  sortDailyMissions,
} from './studentDashboardEngine';

test('createFreshStudentSubjects zeroes demo scores/levels/mastery and leaves only chapter 1 active', () => {
  const fresh = createFreshStudentSubjects(INITIAL_SUBJECTS);
  assert.equal(fresh.length, INITIAL_SUBJECTS.length);
  for (const subj of fresh) {
    assert.equal(subj.level, 1);
    assert.equal(subj.xp, 0);
    assert.equal(subj.academicScore, 0);
    assert.equal(subj.masteryPercent, 0);
    assert.equal(subj.starsEarned, 0);
    assert.equal(subj.chapters[0].status, 'active');
    assert.equal(subj.chapters[0].starsEarned, 0);
    for (const ch of subj.chapters.slice(1)) {
      assert.equal(ch.status, 'locked');
      assert.equal(ch.starsEarned, 0);
    }
  }
});

test('createFreshStudentMissions, WeeklyStudy, and Badges reset all static demo numbers to zero', () => {
  const freshMissions = createFreshStudentMissions(INITIAL_MISSIONS);
  for (const m of freshMissions) {
    assert.equal(m.progress, 0);
    assert.equal(m.claimed, false);
  }

  const freshWeekly = createFreshWeeklyStudy();
  assert.equal(freshWeekly.length, 7);
  assert.equal(
    freshWeekly.reduce((sum, d) => sum + d.minutes + d.xp, 0),
    0
  );

  const freshBadges = createFreshStudentBadges(INITIAL_STUDENT_PROFILE.badges);
  assert.equal(freshBadges.every((b) => !b.unlocked), true);
});

test('calculateAssessedAcademicSummary separates academic scores from game level and handles zero scores honestly', () => {
  const freshSubjects = createFreshStudentSubjects(INITIAL_SUBJECTS);
  const emptySummary = calculateAssessedAcademicSummary(freshSubjects);
  assert.equal(emptySummary.hasScores, false);
  assert.equal(emptySummary.average, 0);
  assert.equal(emptySummary.gradeLetter, '-');
  assert.equal(emptySummary.label, 'Belum Ada Nilai');
  assert.equal(emptySummary.assessedCount, 0);

  // When only 1 subject has been assessed with 92 (while others remain 0), average MUST be 92 (not 92/6)
  const partialSubjects = freshSubjects.map((s) =>
    s.id === 'matematika' ? { ...s, level: 4, academicScore: 92 } : s
  );
  const partialSummary = calculateAssessedAcademicSummary(partialSubjects);
  assert.equal(partialSummary.hasScores, true);
  assert.equal(partialSummary.assessedCount, 1);
  assert.equal(partialSummary.average, 92);
  assert.equal(partialSummary.gradeLetter, 'A');

  // Unassessed subject badge returns Belum Dinilai
  assert.equal(getAcademicScoreBadge(0).hasScore, false);
  assert.equal(getAcademicScoreBadge(0).label, 'Belum Dinilai');
  assert.equal(getAcademicScoreBadge(86).gradeLetter, 'A-');
});

test('hasStudentStartedLearning returns false for fresh student (triggering empty state) and true once activity exists', () => {
  const freshSubjects = createFreshStudentSubjects(INITIAL_SUBJECTS);
  assert.equal(
    hasStudentStartedLearning({ totalXp: 0, totalStars: 0 }, freshSubjects, []),
    false
  );
  assert.equal(
    hasStudentStartedLearning({ totalXp: 20, totalStars: 0 }, freshSubjects, []),
    true
  );
  assert.equal(
    hasStudentStartedLearning({ totalXp: 0, totalStars: 0 }, freshSubjects, INITIAL_ACTIVITIES.slice(0, 1)),
    true
  );
});

test('getContinueLearningTarget returns null for fresh student and resumes smartly from latest activity', () => {
  const freshSubjects = createFreshStudentSubjects(INITIAL_SUBJECTS);
  assert.equal(getContinueLearningTarget(freshSubjects, []), null);

  // Latest activity is Materi on active chapter -> suggests taking Quiz next
  const afterMaterial = getContinueLearningTarget(freshSubjects, [
    {
      id: 'a-1',
      title: 'Materi Bilangan Cacah & Operasi Campuran',
      subjectId: 'matematika',
      subjectName: 'Matematika',
      activityType: 'Materi',
      scoreLabel: '+20 XP',
      timeAgo: 'Baru saja',
      starsEarned: 1,
      chapterId: 'mat-1',
    },
  ]);
  assert.ok(afterMaterial);
  assert.equal(afterMaterial.subject.id, 'matematika');
  assert.equal(afterMaterial.chapter.id, 'mat-1');
  assert.equal(afterMaterial.actionType, 'quiz');

  // Completed chapter 1 with chapter 2 active -> advances to chapter 2
  const progressed = freshSubjects.map((s) =>
    s.id === 'matematika'
      ? {
          ...s,
          chapters: s.chapters.map((ch, idx) =>
            idx === 0
              ? { ...ch, status: 'completed' as const, starsEarned: 3 }
              : idx === 1
                ? { ...ch, status: 'active' as const }
                : ch
          ),
        }
      : s
  );
  const afterQuiz = getContinueLearningTarget(progressed, [
    {
      id: 'a-2',
      title: 'Kuis Bab 1',
      subjectId: 'matematika',
      subjectName: 'Matematika',
      activityType: 'Kuis',
      scoreLabel: 'Skor 95',
      timeAgo: '5 menit lalu',
      starsEarned: 3,
      chapterId: 'mat-1',
    },
  ]);
  assert.ok(afterQuiz);
  assert.equal(afterQuiz.chapter.id, 'mat-2');
  assert.equal(afterQuiz.actionType, 'material');
});

test('getNextMaterialRecommendation prioritizes lowest mastery subject and avoids duplicating continue target', () => {
  const freshSubjects = createFreshStudentSubjects(INITIAL_SUBJECTS);
  const firstRec = getNextMaterialRecommendation(freshSubjects, [], 4);
  assert.ok(firstRec);
  assert.equal(firstRec.priorityLabel, 'Mulai dari Sini');
  assert.ok(firstRec.subject.gradeRange.includes(4));

  const mixedSubjects = freshSubjects.map((s) =>
    s.id === 'matematika'
      ? { ...s, xp: 300, masteryPercent: 60, academicScore: 90 }
      : s.id === 'ipas'
        ? { ...s, xp: 60, masteryPercent: 15, academicScore: 70 }
        : { ...s, xp: 120, masteryPercent: 40, academicScore: 85 }
  );
  const smartRec = getNextMaterialRecommendation(mixedSubjects, [], 4, {
    subjectId: 'matematika',
    chapterId: 'mat-1',
  });
  assert.ok(smartRec);
  assert.equal(smartRec.subject.id, 'ipas');
  assert.equal(smartRec.priorityLabel, 'Tingkatkan Nilai');
});

test('sortDailyMissions puts claimable missions first and claimed missions last', () => {
  const sorted = sortDailyMissions([
    { ...INITIAL_MISSIONS[0], id: 'claimed', progress: 2, target: 2, claimed: true },
    { ...INITIAL_MISSIONS[1], id: 'weekly', type: 'Mingguan', progress: 1, target: 3, claimed: false },
    { ...INITIAL_MISSIONS[2], id: 'ready', type: 'Harian', progress: 1, target: 1, claimed: false },
    { ...INITIAL_MISSIONS[0], id: 'daily-active', type: 'Harian', progress: 1, target: 2, claimed: false },
  ]);
  assert.deepEqual(
    sorted.map((m) => m.id),
    ['ready', 'daily-active', 'weekly', 'claimed']
  );
});

test('deriveStudentBadges and getQuickChallengeTarget compute live student results', () => {
  const freshSubjects = createFreshStudentSubjects(INITIAL_SUBJECTS);
  const lockedBadges = deriveStudentBadges(
    INITIAL_STUDENT_PROFILE.badges,
    { totalXp: 0, totalStars: 0, streakDays: 0 },
    freshSubjects,
    []
  );
  assert.equal(lockedBadges.every((b) => !b.unlocked), true);

  const target = getQuickChallengeTarget(freshSubjects, [], 4);
  assert.ok(target);
  assert.equal(typeof target.subjectId, 'string');
  assert.equal(typeof target.chapterId, 'string');
});
