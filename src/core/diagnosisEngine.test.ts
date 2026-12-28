import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_DIAGNOSIS_THRESHOLDS,
  classifyMastery,
  computeLearningDiagnosis,
  resolveThresholdsForSubject,
  validateDiagnosisThresholds,
} from './diagnosisEngine';
import type {
  AssessmentQuestionRecord,
  AssessmentResultRecord,
  DiagnosisThresholdConfig,
} from '../types/app';

function makeResult(overrides: Partial<AssessmentResultRecord>): AssessmentResultRecord {
  return {
    resultId: overrides.resultId ?? 'res-1',
    sessionId: overrides.sessionId ?? overrides.resultId ?? 'res-1',
    studentId: overrides.studentId ?? 'stu-1',
    studentName: overrides.studentName ?? 'Bima Pratama',
    classCode: overrides.classCode ?? '4A',
    subjectId: overrides.subjectId ?? 'matematika',
    subjectName: overrides.subjectName ?? 'Matematika',
    grade: overrides.grade ?? 4,
    chapterTitle: overrides.chapterTitle ?? 'Operasi Hitung',
    subchapterTitles: overrides.subchapterTitles ?? ['Penjumlahan'],
    mode: overrides.mode ?? 'kuis',
    resultPolicy: overrides.resultPolicy ?? 'score-and-review',
    totalQuestions: overrides.totalQuestions ?? 4,
    answeredCount: overrides.answeredCount ?? 4,
    correctCount: overrides.correctCount ?? 4,
    incorrectCount: overrides.incorrectCount ?? 0,
    unansweredCount: overrides.unansweredCount ?? 0,
    pendingEssayCount: overrides.pendingEssayCount ?? 0,
    earnedWeight: overrides.earnedWeight ?? 100,
    totalWeight: overrides.totalWeight ?? 100,
    objectiveEarnedWeight: overrides.objectiveEarnedWeight ?? 100,
    objectiveTotalWeight: overrides.objectiveTotalWeight ?? 100,
    objectiveScore: overrides.objectiveScore ?? 100,
    finalScore: overrides.finalScore ?? 100,
    accuracyPercent: overrides.accuracyPercent ?? 100,
    predicate: overrides.predicate ?? 'Sangat Baik',
    durationSeconds: overrides.durationSeconds ?? 180,
    subchapterScores: overrides.subchapterScores ?? [
      {
        chapterTitle: 'Operasi Hitung',
        subchapterTitle: 'Penjumlahan',
        totalQuestions: 4,
        correctCount: 4,
        incorrectCount: 0,
        unansweredCount: 0,
        pendingEssayCount: 0,
        earnedWeight: 100,
        totalWeight: 100,
        score: 100,
      },
    ],
    answers: overrides.answers ?? {},
    reviewStatus: overrides.reviewStatus ?? 'auto_graded',
    createdAtMs: overrides.createdAtMs ?? 1700000000000,
    updatedAtMs: overrides.updatedAtMs ?? 1700000000000,
  };
}

function makeQuestion(overrides: Partial<AssessmentQuestionRecord>): AssessmentQuestionRecord {
  return {
    questionId: overrides.questionId ?? 'q-1',
    subjectId: overrides.subjectId ?? 'matematika',
    grade: overrides.grade ?? 4,
    chapterTitle: overrides.chapterTitle ?? 'Operasi Hitung',
    subchapterTitle: overrides.subchapterTitle ?? 'Perkalian',
    type: overrides.type ?? 'multiple-choice',
    difficulty: overrides.difficulty ?? 'mudah',
    weight: overrides.weight ?? 25,
    question: overrides.question ?? 'Berapa hasil dari 6 × 7?',
    storyContext: overrides.storyContext ?? '',
    imageKey: overrides.imageKey ?? '',
    options: overrides.options ?? ['36', '42', '48', '54'],
    matchingLeft: overrides.matchingLeft ?? [],
    matchingRight: overrides.matchingRight ?? [],
    answerKey: overrides.answerKey ?? { correctIndex: 1 },
    explanation: overrides.explanation ?? '6 × 7 = 42',
    published: true,
    accessKeys: ['PUB_G4_ALL'],
    authorId: 'tch-1',
    authorName: 'Ibu Ratna',
  };
}

test('default thresholds classify 85-100 mastered, 60-84 needs_improvement, 0-59 not_mastered', () => {
  assert.equal(classifyMastery(100, DEFAULT_DIAGNOSIS_THRESHOLDS, 4, 1), 'mastered');
  assert.equal(classifyMastery(85, DEFAULT_DIAGNOSIS_THRESHOLDS, 3, 1), 'mastered');
  assert.equal(classifyMastery(84, DEFAULT_DIAGNOSIS_THRESHOLDS, 3, 1), 'needs_improvement');
  assert.equal(classifyMastery(60, DEFAULT_DIAGNOSIS_THRESHOLDS, 3, 1), 'needs_improvement');
  assert.equal(classifyMastery(59, DEFAULT_DIAGNOSIS_THRESHOLDS, 3, 1), 'not_mastered');
  assert.equal(classifyMastery(0, DEFAULT_DIAGNOSIS_THRESHOLDS, 5, 2), 'not_mastered');
});

test('never concludes mastery or weakness from a single question', () => {
  assert.equal(classifyMastery(0, DEFAULT_DIAGNOSIS_THRESHOLDS, 1, 1), 'insufficient_data');
  assert.equal(classifyMastery(100, DEFAULT_DIAGNOSIS_THRESHOLDS, 1, 1), 'insufficient_data');
  assert.equal(classifyMastery(40, DEFAULT_DIAGNOSIS_THRESHOLDS, 2, 1), 'insufficient_data');

  const diag = computeLearningDiagnosis({
    studentId: 'stu-1',
    studentName: 'Bima',
    classCode: '4A',
    grade: 4,
    results: [
      makeResult({
        totalQuestions: 1,
        correctCount: 0,
        incorrectCount: 1,
        earnedWeight: 0,
        totalWeight: 10,
        finalScore: 0,
        subchapterScores: [
          {
            chapterTitle: 'Operasi Hitung',
            subchapterTitle: 'Pembagian',
            totalQuestions: 1,
            correctCount: 0,
            incorrectCount: 1,
            unansweredCount: 0,
            pendingEssayCount: 0,
            earnedWeight: 0,
            totalWeight: 10,
            score: 0,
          },
        ],
      }),
    ],
  });

  assert.equal(diag.sufficientData, false);
  assert.equal(diag.overallCategory, 'insufficient_data');
  assert.equal(diag.submaterialDiagnoses[0].category, 'insufficient_data');
  assert.equal(diag.submaterialDiagnoses[0].isSufficientData, false);
  assert.ok(diag.suspectedHypotheses.length >= 1);
  assert.equal(diag.dataBackedFindings.length, 0);
});

test('validates and resolves teacher-configurable thresholds properly', () => {
  const invalid = validateDiagnosisThresholds({ masteredMin: 70, developingMin: 75, minQuestionsRequired: 1 });
  assert.equal(invalid.ok, false);
  assert.ok(invalid.errors.length >= 2);

  const configs: DiagnosisThresholdConfig[] = [
    {
      configId: 'default',
      subjectId: 'default',
      grade: 0,
      masteredMin: 80,
      developingMin: 55,
      minQuestionsRequired: 4,
      minAttemptsRequired: 1,
      updatedBy: 'adm-1',
      updatedAtMs: 1,
    },
    {
      configId: 'g4_matematika',
      subjectId: 'matematika',
      grade: 4,
      masteredMin: 90,
      developingMin: 65,
      minQuestionsRequired: 3,
      minAttemptsRequired: 1,
      updatedBy: 'tch-1',
      updatedAtMs: 2,
    },
  ];

  const mathTh = resolveThresholdsForSubject(configs, 'matematika', 4);
  assert.equal(mathTh.masteredMin, 90);
  assert.equal(mathTh.developingMin, 65);

  const ipaTh = resolveThresholdsForSubject(configs, 'ipas', 4);
  assert.equal(ipaTh.masteredMin, 80);
  assert.equal(ipaTh.developingMin, 55);
});

test('generates prerequisite-aware narrative and recommendations matching example style', () => {
  const diag = computeLearningDiagnosis({
    studentId: 'stu-1',
    studentName: 'Bima Pratama',
    classCode: '4A',
    grade: 4,
    results: [
      makeResult({
        resultId: 'res-add',
        createdAtMs: 1700000000000,
        finalScore: 95,
        earnedWeight: 95,
        totalWeight: 100,
        totalQuestions: 4,
        correctCount: 4,
        subchapterScores: [
          {
            chapterTitle: 'Operasi Hitung',
            subchapterTitle: 'Penjumlahan',
            totalQuestions: 4,
            correctCount: 4,
            incorrectCount: 0,
            unansweredCount: 0,
            pendingEssayCount: 0,
            earnedWeight: 95,
            totalWeight: 100,
            score: 95,
          },
        ],
      }),
      makeResult({
        resultId: 'res-mul-div',
        createdAtMs: 1700086400000,
        finalScore: 55,
        earnedWeight: 55,
        totalWeight: 100,
        totalQuestions: 8,
        correctCount: 4,
        incorrectCount: 4,
        subchapterScores: [
          {
            chapterTitle: 'Operasi Hitung',
            subchapterTitle: 'Perkalian',
            totalQuestions: 4,
            correctCount: 3,
            incorrectCount: 1,
            unansweredCount: 0,
            pendingEssayCount: 0,
            earnedWeight: 65,
            totalWeight: 100,
            score: 65,
          },
          {
            chapterTitle: 'Operasi Hitung',
            subchapterTitle: 'Pembagian',
            totalQuestions: 4,
            correctCount: 1,
            incorrectCount: 3,
            unansweredCount: 0,
            pendingEssayCount: 0,
            earnedWeight: 45,
            totalWeight: 100,
            score: 45,
          },
        ],
      }),
    ],
  });

  assert.equal(diag.sufficientData, true);
  assert.match(diag.narrativeSummary, /penjumlahan/i);
  assert.match(diag.narrativeSummary, /perkalian/i);
  assert.match(diag.narrativeSummary, /pembagian/i);
  assert.match(diag.narrativeSummary, /Disarankan mengulang perkalian dasar sebelum melanjutkan ke pembagian/i);
  assert.equal(diag.trendPoints.length, 2);
  assert.ok(diag.recommendations.some((r) => r.priority === 'high' && r.difficulty === 'mudah'));
});

test('detects all 5 error patterns and separates data-backed vs suspected evidence', () => {
  const questions: AssessmentQuestionRecord[] = [
    makeQuestion({
      questionId: 'q-concept-1',
      subjectId: 'ipas',
      subchapterTitle: 'Fotosintesis',
      type: 'multiple-choice',
      question: 'Bagian tumbuhan yang menyerap air adalah?',
      options: ['Daun', 'Akar', 'Bunga', 'Buah'],
      answerKey: { correctIndex: 1 },
    }),
    makeQuestion({
      questionId: 'q-concept-2',
      subjectId: 'ipas',
      subchapterTitle: 'Fotosintesis',
      type: 'multiple-choice',
      question: 'Gas yang dibutuhkan tumbuhan saat fotosintesis?',
      options: ['Oksigen', 'Karbon dioksida', 'Nitrogen', 'Helium'],
      answerKey: { correctIndex: 1 },
    }),
    makeQuestion({
      questionId: 'q-calc-1',
      subjectId: 'matematika',
      subchapterTitle: 'Perkalian',
      type: 'short-answer',
      question: 'Hitung 8 x 9 = ?',
      answerKey: { acceptedAnswers: ['72'] },
    }),
    makeQuestion({
      questionId: 'q-story-1',
      subjectId: 'matematika',
      subchapterTitle: 'Soal Cerita',
      type: 'story-problem',
      storyContext: 'Ibu membeli 3 kantong jeruk berisi masing-masing 12 buah jeruk segar untuk dibagikan.',
      question: 'Berapa total jeruk yang dibeli Ibu?',
      options: ['24', '36', '30', '42'],
      answerKey: { correctIndex: 1 },
    }),
    makeQuestion({
      questionId: 'q-inst-1',
      subjectId: 'ppkn',
      subchapterTitle: 'Simbol Pancasila',
      type: 'complex-multiple-choice',
      question: 'Pilih dua nilai yang sesuai sila ketiga Pancasila.',
      options: ['Persatuan', 'Gotong royong', 'Egois', 'Sombong'],
      answerKey: { correctIndices: [0, 1] },
    }),
  ];

  const diag = computeLearningDiagnosis({
    studentId: 'stu-2',
    studentName: 'Naila',
    classCode: '4A',
    grade: 4,
    questionBank: questions,
    results: [
      makeResult({
        resultId: 'res-err',
        studentId: 'stu-2',
        totalQuestions: 6,
        answeredCount: 5,
        unansweredCount: 1,
        correctCount: 0,
        incorrectCount: 5,
        earnedWeight: 0,
        totalWeight: 100,
        finalScore: 0,
        durationSeconds: 300,
        answers: {
          'q-concept-1': { selectedIndex: 0 }, // concept_error
          'q-concept-2': { selectedIndex: 0 }, // concept_error (2x -> data_backed)
          'q-calc-1': { textValue: '64' }, // calculation_error (1x -> suspected)
          'q-story-1': { selectedIndex: 0 }, // reading_error (1x -> suspected)
          'q-inst-1': { selectedIndices: [0] }, // instruction_error (1x -> suspected)
        },
        subchapterScores: [
          {
            chapterTitle: 'Tumbuhan',
            subchapterTitle: 'Fotosintesis',
            totalQuestions: 3,
            correctCount: 0,
            incorrectCount: 2,
            unansweredCount: 1,
            pendingEssayCount: 0,
            earnedWeight: 0,
            totalWeight: 50,
            score: 0,
          },
          {
            chapterTitle: 'Operasi',
            subchapterTitle: 'Perkalian',
            totalQuestions: 3,
            correctCount: 0,
            incorrectCount: 3,
            unansweredCount: 0,
            pendingEssayCount: 0,
            earnedWeight: 0,
            totalWeight: 50,
            score: 0,
          },
        ],
      }),
    ],
  });

  const types = new Set(diag.errorPatterns.map((p) => p.type));
  assert.ok(types.has('concept_error'));
  assert.ok(types.has('calculation_error'));
  assert.ok(types.has('reading_error'));
  assert.ok(types.has('careless_error'));
  assert.ok(types.has('instruction_error'));

  const concept = diag.errorPatterns.find((p) => p.type === 'concept_error');
  assert.equal(concept?.evidenceLevel, 'data_backed');

  const calc = diag.errorPatterns.find((p) => p.type === 'calculation_error');
  assert.equal(calc?.evidenceLevel, 'suspected');
  assert.ok(diag.dataBackedFindings.length > 0);
  assert.ok(diag.suspectedHypotheses.length > 0);
});

test('handles empty assessment history gracefully without errors', () => {
  const diag = computeLearningDiagnosis({
    studentId: 'stu-empty',
    studentName: 'Siswa Baru',
    classCode: '1A',
    grade: 1,
    results: [],
  });
  assert.equal(diag.totalAssessmentsAnalyzed, 0);
  assert.equal(diag.sufficientData, false);
  assert.equal(diag.overallCategory, 'insufficient_data');
  assert.equal(diag.errorPatterns.length, 0);
  assert.equal(diag.trendPoints.length, 0);
  assert.match(diag.narrativeSummary, /Belum ada data/i);
});

test('updates diagnosis when latest assessment or essay rubric score improves', () => {
  const before = computeLearningDiagnosis({
    studentId: 'stu-1',
    studentName: 'Bima',
    classCode: '4A',
    grade: 4,
    results: [
      makeResult({
        resultId: 'r-1',
        finalScore: 45,
        earnedWeight: 45,
        totalWeight: 100,
        subchapterScores: [
          {
            chapterTitle: 'Cerita',
            subchapterTitle: 'Ide Pokok',
            totalQuestions: 4,
            correctCount: 2,
            incorrectCount: 2,
            unansweredCount: 0,
            pendingEssayCount: 0,
            earnedWeight: 45,
            totalWeight: 100,
            score: 45,
          },
        ],
      }),
    ],
  });
  assert.equal(before.overallCategory, 'not_mastered');

  const afterRubric = computeLearningDiagnosis({
    studentId: 'stu-1',
    studentName: 'Bima',
    classCode: '4A',
    grade: 4,
    results: [
      makeResult({
        resultId: 'r-1',
        finalScore: 90,
        earnedWeight: 90,
        totalWeight: 100,
        reviewStatus: 'graded',
        subchapterScores: [
          {
            chapterTitle: 'Cerita',
            subchapterTitle: 'Ide Pokok',
            totalQuestions: 4,
            correctCount: 4,
            incorrectCount: 0,
            unansweredCount: 0,
            pendingEssayCount: 0,
            earnedWeight: 90,
            totalWeight: 100,
            score: 90,
          },
        ],
      }),
    ],
  });
  assert.equal(afterRubric.overallCategory, 'mastered');
  assert.equal(afterRubric.overallScore, 90);
});
