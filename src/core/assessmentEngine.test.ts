import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canResumeSession,
  evaluateAssessment,
  evaluateSingleQuestion,
  filterQuestionsForStudent,
  formatCountdown,
  getModeTimerSettings,
  isAnswerProvided,
  mergeAssessmentQuestions,
  shouldRevealAnswerKey,
  shouldRevealScore,
  validateAssessmentQuestionInput,
} from './assessmentEngine';
import { QUESTION_BANK_CATALOG, buildDefaultExamPolicy } from './questionBankCatalog';
import type { AssessmentQuestionRecord, AssessmentSessionRecord, StudentAnswerValue } from '../types/app';

const grade4MathQuestions = QUESTION_BANK_CATALOG.filter(
  (q) => q.subjectId === 'matematika' && q.grade === 4
);

test('Grade 4 Math catalog contains all 8 required question types', () => {
  const types = new Set(grade4MathQuestions.map((q) => q.type));
  assert.equal(types.size, 8);
  for (const requiredType of [
    'multiple-choice',
    'complex-multiple-choice',
    'true-false',
    'short-answer',
    'matching',
    'essay',
    'image-based',
    'story-problem',
  ]) {
    assert.ok(types.has(requiredType as AssessmentQuestionRecord['type']), `Missing type ${requiredType}`);
  }
});

test('INVARIANT: Blank or empty answers NEVER count as correct across all 8 question types', () => {
  const blankPayloads: Array<StudentAnswerValue | undefined> = [
    undefined,
    {},
    { selectedIndex: -1 },
    { selectedIndices: [] },
    { textValue: '   ' },
    { matchingPairs: {} },
    { matchingPairs: { Segitiga: '' } },
    { essayText: '    \n  ' },
  ];

  for (const question of grade4MathQuestions) {
    for (const blank of blankPayloads) {
      assert.equal(
        isAnswerProvided(question, blank),
        false,
        `Blank payload should not count as provided for ${question.type}`
      );
      const res = evaluateSingleQuestion(question, blank);
      assert.equal(res.answered, false);
      assert.equal(res.isCorrect, false);
      assert.equal(res.earnedWeight, 0);
    }
  }

  const allBlankSummary = evaluateAssessment(grade4MathQuestions, {}, 'ujian', 120);
  assert.equal(allBlankSummary.answeredCount, 0);
  assert.equal(allBlankSummary.unansweredCount, grade4MathQuestions.length);
  assert.equal(allBlankSummary.correctCount, 0);
  assert.equal(allBlankSummary.earnedWeight, 0);
  assert.equal(allBlankSummary.score, 0);
  assert.equal(allBlankSummary.starsEarned, 0);
});

test('All 8 question types score accurately when answered correctly', () => {
  const perfectAnswers: Record<string, StudentAnswerValue> = {
    q_mat_g4_mc_01: { selectedIndex: 0 },
    q_mat_g4_cmc_02: { selectedIndices: [0, 2, 3] },
    q_mat_g4_tf_03: { booleanValue: true },
    q_mat_g4_sa_04: { textValue: ' 60 ' },
    q_mat_g4_match_05: {
      matchingPairs: {
        Segitiga: '3 sisi',
        Persegi: '4 sisi sama panjang',
        'Segi Lima': '5 sisi',
      },
    },
    q_mat_g4_img_06: { selectedIndex: 2 },
    q_mat_g4_story_07: { selectedIndex: 1 },
    q_mat_g4_essay_08: {
      essayText: 'Karena kue yang dibagi dua bagian potongannya lebih besar daripada dibagi empat bagian.',
    },
  };

  const summary = evaluateAssessment(grade4MathQuestions, perfectAnswers, 'kuis', 240);
  assert.equal(summary.answeredCount, 8);
  assert.equal(summary.correctCount, 8);
  assert.equal(summary.score, 100);
  assert.equal(summary.starsEarned, 3);
  assert.equal(summary.needsManualReview, true); // essay present
});

test('Complex multiple-choice penalizes wrong guesses and awards partial credit only for clean subsets', () => {
  const cmc = grade4MathQuestions.find((q) => q.type === 'complex-multiple-choice')!;
  const withWrongPick = evaluateSingleQuestion(cmc, { selectedIndices: [0, 1, 2, 3] });
  assert.equal(withWrongPick.isCorrect, false);
  assert.equal(withWrongPick.earnedWeight, 0);

  const cleanPartial = evaluateSingleQuestion(cmc, { selectedIndices: [0, 2] });
  assert.equal(cleanPartial.isCorrect, false);
  assert.ok(cleanPartial.earnedWeight > 0 && cleanPartial.earnedWeight < cmc.weight);
});

test('INVARIANT: Answer keys NEVER revealed before exam finishes; Latihan allows instant check; Ujian honors teacher result policy', () => {
  // Active exam/quiz/evaluation MUST NEVER reveal answer key
  assert.equal(shouldRevealAnswerKey({ mode: 'ujian', isFinished: false, resultPolicy: 'score-and-review', isCheckedInPractice: true }), false);
  assert.equal(shouldRevealAnswerKey({ mode: 'evaluasi', isFinished: false, resultPolicy: 'score-and-review', isCheckedInPractice: true }), false);
  assert.equal(shouldRevealAnswerKey({ mode: 'kuis', isFinished: false, resultPolicy: 'score-and-review', isCheckedInPractice: true }), false);

  // Latihan reveals ONLY after student clicks check
  assert.equal(shouldRevealAnswerKey({ mode: 'latihan', isFinished: false, resultPolicy: 'teacher-release', isCheckedInPractice: false }), false);
  assert.equal(shouldRevealAnswerKey({ mode: 'latihan', isFinished: false, resultPolicy: 'teacher-release', isCheckedInPractice: true }), true);

  // Finished Ujian strictly honors teacher resultPolicy
  assert.equal(shouldRevealAnswerKey({ mode: 'ujian', isFinished: true, resultPolicy: 'score-and-review' }), true);
  assert.equal(shouldRevealAnswerKey({ mode: 'ujian', isFinished: true, resultPolicy: 'score-only' }), false);
  assert.equal(shouldRevealAnswerKey({ mode: 'ujian', isFinished: true, resultPolicy: 'teacher-release' }), false);

  assert.equal(shouldRevealScore({ mode: 'ujian', isFinished: true, resultPolicy: 'score-and-review' }), true);
  assert.equal(shouldRevealScore({ mode: 'ujian', isFinished: true, resultPolicy: 'score-only' }), true);
  assert.equal(shouldRevealScore({ mode: 'ujian', isFinished: true, resultPolicy: 'teacher-release' }), false);
});

test('Session resume obeys policy allowResumeOnDisconnect, session status, and remaining time', () => {
  const policyAllow = buildDefaultExamPolicy('matematika', 4);
  const policyDeny = { ...policyAllow, allowResumeOnDisconnect: false };

  const activeSession: AssessmentSessionRecord = {
    sessionId: 'sess_1',
    studentId: 'stu_1',
    classCode: '4A',
    subjectId: 'matematika',
    grade: 4,
    mode: 'ujian',
    currentIndex: 2,
    answers: { q_mat_g4_mc_01: { selectedIndex: 0 } },
    remainingSeconds: 600,
    allowResume: true,
    status: 'in_progress',
    startedAtMs: Date.now() - 300000,
    updatedAtMs: Date.now(),
  };

  assert.equal(canResumeSession(activeSession, policyAllow), true);
  assert.equal(canResumeSession(activeSession, policyDeny), false);
  assert.equal(canResumeSession({ ...activeSession, status: 'submitted' }, policyAllow), false);
  assert.equal(canResumeSession({ ...activeSession, remainingSeconds: 0 }, policyAllow), false);
  assert.equal(formatCountdown(65), '01:05');
  assert.equal(formatCountdown(0), '00:00');
});

test('validateAssessmentQuestionInput validates required fields and catches invalid question forms', () => {
  const invalid = validateAssessmentQuestionInput({
    subjectId: 'matematika',
    grade: 4,
    chapterTitle: '',
    subchapterTitle: '',
    type: 'short-answer',
    difficulty: 'mudah',
    weight: 0,
    question: 'Hi',
    storyContext: '',
    imageKey: '',
    options: [],
    matchingLeft: [],
    matchingRight: [],
    answerKey: { acceptedAnswers: [] },
    explanation: '',
    published: true,
  });
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.chapterTitle);
  assert.ok(invalid.errors.question);
  assert.ok(invalid.errors.weight);
  assert.ok(invalid.errors.answerKey);
});

test('getModeTimerSettings resolves independent Evaluasi and Ujian timers while keeping Latihan & Kuis untimed', () => {
  const customPolicy = {
    ...buildDefaultExamPolicy('matematika', 4),
    evalTimerEnabled: true,
    evalTimerMinutes: 10,
    timerEnabled: true,
    timerMinutes: 45,
  };

  assert.deepEqual(getModeTimerSettings('evaluasi', customPolicy), {
    timerEnabled: true,
    timerMinutes: 10,
  });
  assert.deepEqual(getModeTimerSettings('ujian', customPolicy), {
    timerEnabled: true,
    timerMinutes: 45,
  });
  assert.deepEqual(getModeTimerSettings('latihan', customPolicy), {
    timerEnabled: false,
    timerMinutes: 0,
  });
  assert.deepEqual(getModeTimerSettings('kuis', customPolicy), {
    timerEnabled: false,
    timerMinutes: 0,
  });

  // Turning off Evaluasi timer leaves Ujian timer active and allows resuming an Evaluasi session even at 0s
  const evalUntimedPolicy = {
    ...customPolicy,
    evalTimerEnabled: false,
  };
  assert.equal(getModeTimerSettings('evaluasi', evalUntimedPolicy).timerEnabled, false);
  assert.equal(getModeTimerSettings('ujian', evalUntimedPolicy).timerEnabled, true);
  assert.equal(
    canResumeSession(
      {
        sessionId: 'sess_eval',
        studentId: 'stu_1',
        classCode: '4A',
        subjectId: 'matematika',
        grade: 4,
        mode: 'evaluasi',
        currentIndex: 1,
        answers: {},
        remainingSeconds: 0,
        allowResume: true,
        status: 'in_progress',
        startedAtMs: Date.now() - 10000,
        updatedAtMs: Date.now(),
      },
      evalUntimedPolicy
    ),
    true
  );
});

import {
  aggregateSubchapterScoresAcrossResults,
  applyTeacherRubricGrades,
  buildAssessmentResultRecord,
  buildScoreTrendSeries,
  createAttemptSessionId,
  filterAssessmentResults,
  formatDurationLabel,
  getEffectiveEssayRubric,
  hasDuplicateResultForSession,
} from './assessmentEngine';

function makeWeightedQuestion(
  overrides: Partial<AssessmentQuestionRecord> & { questionId: string; weight: number }
): AssessmentQuestionRecord {
  return {
    subjectId: 'matematika',
    grade: 4,
    chapterTitle: 'Bab 1: Pecahan',
    subchapterTitle: 'Membandingkan Pecahan',
    type: 'multiple-choice',
    difficulty: 'sedang',
    question: 'Contoh soal berbobot',
    storyContext: '',
    imageKey: '',
    options: ['Benar', 'Salah A', 'Salah B', 'Salah C'],
    matchingLeft: [],
    matchingRight: [],
    answerKey: { correctIndex: 0 },
    explanation: 'Penjelasan singkat soal.',
    published: true,
    accessKeys: ['PUB_G4_ALL'],
    authorId: 'guru_1',
    authorName: 'Bu Sari',
    ...overrides,
  };
}

test('TAHAP 7: Objective formula Nilai = (earnedWeight / totalWeight) * 100 across right, wrong, blank, and unequal weights', () => {
  const weightedSet: AssessmentQuestionRecord[] = [
    makeWeightedQuestion({ questionId: 'w1', weight: 10, subchapterTitle: 'Sub A' }), // Benar -> 10
    makeWeightedQuestion({ questionId: 'w2', weight: 20, subchapterTitle: 'Sub A' }), // Salah -> 0
    makeWeightedQuestion({ questionId: 'w3', weight: 30, subchapterTitle: 'Sub B' }), // Kosong -> 0
    makeWeightedQuestion({ questionId: 'w4', weight: 40, subchapterTitle: 'Sub B' }), // Benar -> 40
  ];

  // All correct -> 100
  const allRight = evaluateAssessment(
    weightedSet,
    { w1: { selectedIndex: 0 }, w2: { selectedIndex: 0 }, w3: { selectedIndex: 0 }, w4: { selectedIndex: 0 } },
    'ujian',
    180
  );
  assert.equal(allRight.score, 100);
  assert.equal(allRight.correctCount, 4);
  assert.equal(allRight.incorrectCount, 0);
  assert.equal(allRight.unansweredCount, 0);
  assert.equal(allRight.accuracyPercent, 100);

  // All wrong -> 0
  const allWrong = evaluateAssessment(
    weightedSet,
    { w1: { selectedIndex: 1 }, w2: { selectedIndex: 2 }, w3: { selectedIndex: 3 }, w4: { selectedIndex: 1 } },
    'ujian',
    150
  );
  assert.equal(allWrong.score, 0);
  assert.equal(allWrong.correctCount, 0);
  assert.equal(allWrong.incorrectCount, 4);
  assert.equal(allWrong.unansweredCount, 0);
  assert.equal(allWrong.accuracyPercent, 0);

  // Mixed unequal weights: (10 + 40) / (10 + 20 + 30 + 40) * 100 = 50
  const mixed = evaluateAssessment(
    weightedSet,
    {
      w1: { selectedIndex: 0 }, // correct (10)
      w2: { selectedIndex: 2 }, // wrong (0)
      // w3 blank (0)
      w4: { selectedIndex: 0 }, // correct (40)
    },
    'evaluasi',
    210
  );
  assert.equal(mixed.totalQuestions, 4);
  assert.equal(mixed.correctCount, 2);
  assert.equal(mixed.incorrectCount, 1);
  assert.equal(mixed.unansweredCount, 1);
  assert.equal(mixed.pendingEssayCount, 0);
  assert.equal(mixed.earnedWeight, 50);
  assert.equal(mixed.totalWeight, 100);
  assert.equal(mixed.score, 50);
  assert.equal(mixed.accuracyPercent, 50);
  assert.equal(mixed.reviewStatus, 'auto_graded');

  // Verify Submateri scores: Sub A = 10/30 -> 33, Sub B = 40/70 -> 57
  const subA = mixed.subchapterScores.find((s) => s.subchapterTitle === 'Sub A')!;
  const subB = mixed.subchapterScores.find((s) => s.subchapterTitle === 'Sub B')!;
  assert.equal(subA.score, 33);
  assert.equal(subA.correctCount, 1);
  assert.equal(subA.incorrectCount, 1);
  assert.equal(subB.score, 57);
  assert.equal(subB.correctCount, 1);
  assert.equal(subB.unansweredCount, 1);
});

test('TAHAP 7: Differing-wording essay is NEVER marked wrong automatically and recalculates cleanly via teacher rubric', () => {
  const objQ = makeWeightedQuestion({
    questionId: 'obj_1',
    weight: 60,
    chapterTitle: 'Bab 2: Energi',
    subchapterTitle: 'Sumber Energi',
  });
  const essayQ = makeWeightedQuestion({
    questionId: 'ess_1',
    type: 'essay',
    weight: 40,
    chapterTitle: 'Bab 2: Energi',
    subchapterTitle: 'Manfaat Matahari',
    answerKey: {
      essayKeywords: ['fotosintesis', 'listrik', 'menjemur'],
      sampleEssayAnswer: 'Matahari membantu fotosintesis, menjemur pakaian, dan pembangkit listrik.',
    },
    essayRubric: [
      { id: 'c1', criterion: 'Gagasan Utama', maxPoints: 25, description: 'Konsep tepat walau bahasa berbeda.' },
      { id: 'c2', criterion: 'Kejelasan Contoh', maxPoints: 15, description: 'Memberi contoh nyata.' },
    ],
  });

  // Student paraphrases using completely different words (0 keyword hits)
  const answers: Record<string, StudentAnswerValue> = {
    obj_1: { selectedIndex: 0 }, // 60/60
    ess_1: {
      essayText: 'Cahaya surya menghangatkan bumi, membantu tumbuhan membuat makanannya, serta mengeringkan cucian di halaman.',
    },
  };

  const singleEssay = evaluateSingleQuestion(essayQ, answers.ess_1);
  assert.equal(singleEssay.essayStatus, 'pending_review');
  assert.equal(singleEssay.needsManualReview, true);
  assert.match(singleEssay.feedbackLabel, /tidak dinilai salah otomatis/i);

  const summary = evaluateAssessment([objQ, essayQ], answers, 'evaluasi', 125);
  assert.equal(summary.incorrectCount, 0); // Essay MUST NOT count as wrong!
  assert.equal(summary.pendingEssayCount, 1);
  assert.equal(summary.reviewStatus, 'pending_review');
  assert.equal(summary.objectiveEarnedWeight, 60);
  assert.equal(summary.objectiveTotalWeight, 60);
  assert.equal(summary.objectiveScore, 100);

  const resultRecord = buildAssessmentResultRecord({
    sessionId: 'sess_rubric_test_1',
    studentId: 'stu_1',
    studentName: 'Bima',
    classCode: '4A',
    subjectId: 'ipas',
    subjectName: 'IPAS',
    grade: 4,
    chapterTitle: 'Bab 2: Energi',
    mode: 'evaluasi',
    resultPolicy: 'score-and-review',
    durationSeconds: 125,
    questions: [objQ, essayQ],
    answers,
    summary,
    nowMs: 1_700_000_000_000,
  });

  // Teacher scores rubric: 23/25 + 13/15 = 36/40 -> Total = (60 + 36) / 100 = 96
  const graded = applyTeacherRubricGrades({
    result: resultRecord,
    questions: [objQ, essayQ],
    essayGrades: {
      ess_1: {
        rubricScores: { c1: 23, c2: 13 },
        awardedPoints: 36,
        maxPoints: 40,
        comment: 'Penjelasan mandiri yang sangat bagus!',
      },
    },
    reviewerName: 'Bu Sari',
    teacherFeedback: 'Pertahankan pemahaman konseptualmu!',
    nowMs: 1_700_000_050_000,
  });

  assert.equal(graded.reviewStatus, 'graded');
  assert.equal(graded.pendingEssayCount, 0);
  assert.equal(graded.earnedWeight, 96);
  assert.equal(graded.finalScore, 96);
  assert.equal(graded.correctCount, 2);
  assert.equal(graded.accuracyPercent, 100);
  assert.equal(graded.predicate, 'Sangat Baik');
  assert.equal(graded.reviewedBy, 'Bu Sari');
  assert.equal(graded.subchapterScores.find((s) => s.subchapterTitle === 'Manfaat Matahari')?.score, 90);
  // Core objective fields remain locked
  assert.equal(graded.objectiveEarnedWeight, 60);
  assert.equal(graded.durationSeconds, 125);

  // Default rubric sums exactly to question weight
  const fallbackRubric = getEffectiveEssayRubric({ weight: 25 });
  assert.equal(
    fallbackRubric.reduce((sum, r) => sum + r.maxPoints, 0),
    25
  );
});

test('TAHAP 7: Duplicate session guard, 5-dimension grade history filter, submateri aggregation, and score trend chart series', () => {
  const now = new Date('2026-12-21T10:00:00Z').getTime();
  const s1 = createAttemptSessionId('stu_1', 'matematika', 4, 'ujian', now);
  const s2 = createAttemptSessionId('stu_1', 'matematika', 4, 'ujian', now + 10);
  assert.notEqual(s1, s2);

  const baseQ1 = makeWeightedQuestion({ questionId: 'fq1', weight: 50, subjectId: 'matematika', chapterTitle: 'Bab 1', subchapterTitle: 'Pecahan Senilai' });
  const baseQ2 = makeWeightedQuestion({ questionId: 'fq2', weight: 50, subjectId: 'ipas', chapterTitle: 'Bab 2', subchapterTitle: 'Siklus Air' });

  const r1 = buildAssessmentResultRecord({
    sessionId: 'sess_dup_001',
    studentId: 'stu_1',
    studentName: 'Bima',
    classCode: '4A',
    subjectId: 'matematika',
    subjectName: 'Matematika',
    grade: 4,
    chapterTitle: 'Bab 1',
    mode: 'kuis',
    resultPolicy: 'score-and-review',
    durationSeconds: 95,
    questions: [baseQ1],
    answers: { fq1: { selectedIndex: 1 } },
    summary: evaluateAssessment([baseQ1], { fq1: { selectedIndex: 1 } }, 'kuis', 95),
    nowMs: now - 10 * 24 * 60 * 60 * 1000,
  });

  const r2 = buildAssessmentResultRecord({
    sessionId: 'sess_dup_002',
    studentId: 'stu_1',
    studentName: 'Bima',
    classCode: '4A',
    subjectId: 'ipas',
    subjectName: 'IPAS',
    grade: 4,
    chapterTitle: 'Bab 2',
    mode: 'ujian',
    resultPolicy: 'score-and-review',
    durationSeconds: 180,
    questions: [baseQ2],
    answers: { fq2: { selectedIndex: 0 } },
    summary: evaluateAssessment([baseQ2], { fq2: { selectedIndex: 0 } }, 'ujian', 180),
    nowMs: now - 2 * 60 * 60 * 1000,
  });

  assert.equal(r1.resultId, r1.sessionId);
  assert.equal(hasDuplicateResultForSession([r1, r2], 'sess_dup_001'), true);
  assert.equal(hasDuplicateResultForSession([r1, r2], 'sess_dup_999'), false);

  assert.equal(
    filterAssessmentResults([r1, r2], { subjectId: 'matematika', chapterTitle: 'all', subchapterTitle: 'all', dateFilter: 'all', mode: 'all' }, now).length,
    1
  );
  assert.equal(
    filterAssessmentResults([r1, r2], { subjectId: 'all', chapterTitle: 'Bab 2', subchapterTitle: 'Siklus Air', dateFilter: 'today', mode: 'ujian' }, now).length,
    1
  );
  assert.equal(
    filterAssessmentResults([r1, r2], { subjectId: 'all', chapterTitle: 'all', subchapterTitle: 'all', dateFilter: '7d', mode: 'all' }, now).length,
    1
  );
  assert.equal(
    filterAssessmentResults([r1, r2], { subjectId: 'all', chapterTitle: 'all', subchapterTitle: 'all', dateFilter: '30d', mode: 'all' }, now).length,
    2
  );
  // Multi-chapter exam filtering matches subchapterScores.chapterTitle even if primary chapterTitle differs
  const qMulti1 = makeWeightedQuestion({ questionId: 'mq1', weight: 50, chapterTitle: 'Bab 1: Bilangan', subchapterTitle: 'Pecahan' });
  const qMulti2 = makeWeightedQuestion({ questionId: 'mq2', weight: 50, chapterTitle: 'Bab 2: Geometri', subchapterTitle: 'Bangun Datar' });
  const rMulti = buildAssessmentResultRecord({
    sessionId: 'sess_multi_ch',
    studentId: 'stu_1',
    studentName: 'Bima',
    classCode: '4A',
    subjectId: 'matematika',
    subjectName: 'Matematika',
    grade: 4,
    chapterTitle: 'Bab 1: Bilangan',
    mode: 'evaluasi',
    resultPolicy: 'score-and-review',
    durationSeconds: 120,
    questions: [qMulti1, qMulti2],
    answers: { mq1: { selectedIndex: 0 }, mq2: { selectedIndex: 0 } },
    summary: evaluateAssessment([qMulti1, qMulti2], { mq1: { selectedIndex: 0 }, mq2: { selectedIndex: 0 } }, 'evaluasi', 120),
    nowMs: now,
  });
  assert.equal(
    filterAssessmentResults([rMulti], { subjectId: 'matematika', chapterTitle: 'Bab 2: Geometri', subchapterTitle: 'all', dateFilter: 'all', mode: 'all' }, now).length,
    1
  );

  const trend = buildScoreTrendSeries([r2, r1]);
  assert.equal(trend.length, 2);
  assert.equal(trend[0].id, 'sess_dup_001'); // sorted oldest -> newest
  assert.equal(trend[1].id, 'sess_dup_002');
  assert.equal(trend[0].score, 0);
  assert.equal(trend[1].score, 100);

  const agg = aggregateSubchapterScoresAcrossResults([r1, r2]);
  assert.equal(agg.length, 2);
  assert.equal(formatDurationLabel(95), '1 mnt 35 dtk');
  assert.equal(formatDurationLabel(180), '3 mnt');
});

test('mergeAssessmentQuestions and filterQuestionsForStudent prioritize newest cloud-uploaded questions first', () => {
  const catalog = [
    makeWeightedQuestion({ questionId: 'cat_1', weight: 10, source: 'catalog', grade: 4, subjectId: 'matematika' }),
    makeWeightedQuestion({ questionId: 'cat_2', weight: 10, source: 'catalog', grade: 4, subjectId: 'matematika' }),
  ];
  const cloud = [
    makeWeightedQuestion({ questionId: 'cld_old', weight: 10, source: 'cloud', grade: 4, subjectId: 'matematika', updatedAtMs: 1000 }),
    makeWeightedQuestion({ questionId: 'cld_new', weight: 10, source: 'cloud', grade: 4, subjectId: 'matematika', updatedAtMs: 2000 }),
  ];

  const merged = mergeAssessmentQuestions(catalog, cloud, []);
  assert.deepEqual(
    merged.map((q) => q.questionId),
    ['cld_new', 'cld_old', 'cat_1', 'cat_2']
  );

  const studentList = filterQuestionsForStudent(merged, { subjectId: 'matematika', grade: 4 });
  assert.equal(studentList[0].questionId, 'cld_new');
  assert.equal(studentList[1].questionId, 'cld_old');
});

