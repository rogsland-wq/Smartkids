import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateAcademicAverage,
  calculateOverallMastery,
  calculateQuizSummary,
  getDefaultHomeForRole,
  getLevelProgress,
  validateLoginForm,
  validateRegisterForm,
} from './learningEngine';
import type { QuizQuestion } from '../types/app';

const sampleQuestions: QuizQuestion[] = [
  {
    id: 'q1',
    question: '2 + 2 = ?',
    options: ['3', '4', '5', '6'],
    correctIndex: 1,
    explanation: '2 ditambah 2 sama dengan 4.',
    xpReward: 40,
  },
  {
    id: 'q2',
    question: '3 x 4 = ?',
    options: ['7', '10', '12', '14'],
    correctIndex: 2,
    explanation: '3 dikali 4 sama dengan 12.',
    xpReward: 40,
  },
  {
    id: 'q3',
    question: '10 - 3 = ?',
    options: ['7', '6', '8', '5'],
    correctIndex: 0,
    explanation: '10 dikurangi 3 sama dengan 7.',
    xpReward: 40,
  },
  {
    id: 'q4',
    question: '20 : 5 = ?',
    options: ['2', '3', '4', '5'],
    correctIndex: 2,
    explanation: '20 dibagi 5 sama dengan 4.',
    xpReward: 40,
  },
];

test('calculateQuizSummary awards 3 stars and streak bonus on perfect score', () => {
  const result = calculateQuizSummary([1, 2, 0, 2], sampleQuestions, 4);
  assert.equal(result.correctCount, 4);
  assert.equal(result.score, 100);
  assert.equal(result.starsEarned, 3);
  assert.equal(result.xpEarned, 160 + 45);
  assert.equal(result.predicate, 'Luar Biasa!');
});

test('calculateQuizSummary awards 2 stars at 75% accuracy', () => {
  const result = calculateQuizSummary([1, 2, 0, 0], sampleQuestions, 3);
  assert.equal(result.correctCount, 3);
  assert.equal(result.score, 75);
  assert.equal(result.starsEarned, 2);
  assert.equal(result.predicate, 'Hebat Sekali!');
});

test('calculateQuizSummary handles zero correct answers gracefully with encouragement XP', () => {
  const result = calculateQuizSummary([0, 0, 1, 0], sampleQuestions, 0);
  assert.equal(result.correctCount, 0);
  assert.equal(result.starsEarned, 0);
  assert.equal(result.xpEarned, 10);
  assert.equal(result.predicate, 'Ayo Coba Lagi!');
});

test('calculateOverallMastery and calculateAcademicAverage return rounded values', () => {
  const subjects = [
    { masteryPercent: 80, academicScore: 90 },
    { masteryPercent: 75, academicScore: 88 },
    { masteryPercent: 90, academicScore: 94 },
  ];
  assert.equal(calculateOverallMastery(subjects), 82);
  const avg = calculateAcademicAverage(subjects);
  assert.equal(avg.average, 90.7);
  assert.equal(avg.gradeLetter, 'A');
});

test('getLevelProgress calculates level and progress percent accurately', () => {
  const p = getLevelProgress(625, 250);
  assert.equal(p.level, 3);
  assert.equal(p.currentLevelXp, 125);
  assert.equal(p.percent, 50);
});

test('validateLoginForm rejects empty inputs and accepts valid inputs', () => {
  const emptyRes = validateLoginForm('', '');
  assert.equal(emptyRes.valid, false);
  assert.ok(emptyRes.errors.identifier);
  assert.ok(emptyRes.errors.password);

  const okRes = validateLoginForm('bima@smartkids.id', 'belajar123');
  assert.equal(okRes.valid, true);
});

test('validateRegisterForm enforces student grade range 1-6 and email format', () => {
  const badRes = validateRegisterForm({
    name: 'A',
    email: 'bukan-email',
    password: '123',
    role: 'student',
    grade: 8,
  });
  assert.equal(badRes.valid, false);
  assert.ok(badRes.errors.name);
  assert.ok(badRes.errors.email);
  assert.ok(badRes.errors.password);
  assert.ok(badRes.errors.grade);

  const goodRes = validateRegisterForm({
    name: 'Raka Pratama',
    email: 'raka@smartkids.id',
    password: 'rahasia123',
    role: 'student',
    grade: 4,
  });
  assert.equal(goodRes.valid, true);
});

test('getDefaultHomeForRole maps all roles to expected home pages', () => {
  assert.equal(getDefaultHomeForRole('student'), 'student-dashboard');
  assert.equal(getDefaultHomeForRole('parent'), 'parent-dashboard');
  assert.equal(getDefaultHomeForRole('teacher'), 'teacher-dashboard');
  assert.equal(getDefaultHomeForRole('admin'), 'admin-dashboard');
});
