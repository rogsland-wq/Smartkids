import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAccessKeys,
  canManageMaterial,
  extractAllowedGradesFromClasses,
  filterMaterialsForUser,
  generateMaterialId,
  groupMaterialsByChapter,
  mergeCloudAndCatalogMaterials,
  toSafeYoutubeEmbedUrl,
  validateLearningMaterialInput,
} from './materialEngine';
import type { LearningMaterialInput, LearningMaterialRecord } from '../types/app';

function makeMaterial(overrides: Partial<LearningMaterialRecord> = {}): LearningMaterialRecord {
  const grade = overrides.grade ?? 3;
  const published = overrides.published ?? true;
  const allowedClassCodes = overrides.allowedClassCodes ?? [];
  return {
    materialId: overrides.materialId ?? 'mat-test-1',
    subjectId: overrides.subjectId ?? 'matematika',
    grade,
    chapterNumber: overrides.chapterNumber ?? 1,
    chapterTitle: overrides.chapterTitle ?? 'Bilangan & Operasi Hitung',
    subchapterOrder: overrides.subchapterOrder ?? 1,
    subchapterTitle: overrides.subchapterTitle ?? 'Pengenalan Angka',
    title: overrides.title ?? 'Mengenal Nilai Tempat Ribuan',
    explanation: overrides.explanation ?? 'Setiap angka pada bilangan memiliki nilai tempat satuan, puluhan, ratusan, dan ribuan.',
    illustrationKey: overrides.illustrationKey ?? 'matematika',
    exampleQuestion: overrides.exampleQuestion ?? 'Nilai tempat angka 4 pada 4.250 adalah?',
    exampleSteps: overrides.exampleSteps ?? ['Lihat posisi angka 4 di paling kiri', 'Posisi keempat dari kanan adalah ribuan'],
    exampleAnswer: overrides.exampleAnswer ?? '4.000 (Ribuan)',
    videoUrl: overrides.videoUrl ?? '',
    summaryPoints: overrides.summaryPoints ?? ['Nilai tempat menentukan besar suatu angka.'],
    practicePrompt: overrides.practicePrompt ?? 'Angka 7 pada 3.720 menempati nilai tempat...',
    practiceOptions: overrides.practiceOptions ?? ['Satuan', 'Puluhan', 'Ratusan', 'Ribuan'],
    practiceCorrectIndex: overrides.practiceCorrectIndex ?? 2,
    practiceFeedbackCorrect: overrides.practiceFeedbackCorrect ?? 'Hebat! Angka 7 bernilai 700 (Ratusan).',
    practiceFeedbackRetry: overrides.practiceFeedbackRetry ?? 'Yuk cek lagi posisi angka ketiga dari kanan.',
    published,
    allowedClassCodes,
    accessKeys: overrides.accessKeys ?? buildAccessKeys(grade, published, allowedClassCodes),
    authorId: overrides.authorId ?? 'admin-1',
    authorName: overrides.authorName ?? 'Kurikulum Smart Kids',
    source: overrides.source ?? 'catalog',
  };
}

test('extractAllowedGradesFromClasses extracts unique sorted grades from teacher class codes', () => {
  assert.deepEqual(extractAllowedGradesFromClasses(['4A', '2B', '4B']), [2, 4]);
  assert.deepEqual(extractAllowedGradesFromClasses([]), []);
  assert.deepEqual(extractAllowedGradesFromClasses(undefined), []);
});

test('buildAccessKeys aligns with Firestore rules for draft, all-class published, and class-restricted materials', () => {
  assert.deepEqual(buildAccessKeys(3, false, ['3A']), ['DRAFT_G3']);
  assert.deepEqual(buildAccessKeys(3, true, []), ['PUB_G3_ALL']);
  assert.deepEqual(buildAccessKeys(3, true, ['3A', '3B', '4A']), ['PUB_G3_3A', 'PUB_G3_3B']);
});

test('filterMaterialsForUser enforces strict grade, published, and classCode isolation for students', () => {
  const dataset = [
    makeMaterial({ materialId: 'g3-pub-all', grade: 3, published: true, allowedClassCodes: [] }),
    makeMaterial({ materialId: 'g3-pub-3a', grade: 3, published: true, allowedClassCodes: ['3A'] }),
    makeMaterial({ materialId: 'g3-pub-3b', grade: 3, published: true, allowedClassCodes: ['3B'] }),
    makeMaterial({ materialId: 'g3-draft', grade: 3, published: false, allowedClassCodes: [] }),
    makeMaterial({ materialId: 'g4-pub-all', grade: 4, published: true, allowedClassCodes: [] }),
  ];

  const student3A = filterMaterialsForUser(dataset, { role: 'student', grade: 3, classCode: '3A' });
  assert.deepEqual(
    student3A.map((m) => m.materialId),
    ['g3-pub-all', 'g3-pub-3a']
  );

  const teacher3 = filterMaterialsForUser(dataset, { role: 'teacher', assignedClasses: ['3A'] });
  assert.deepEqual(
    teacher3.map((m) => m.materialId),
    ['g3-pub-all', 'g3-pub-3a', 'g3-pub-3b', 'g3-draft']
  );

  const adminAll = filterMaterialsForUser(dataset, { role: 'admin' });
  assert.equal(adminAll.length, 5);
});

test('canManageMaterial grants permission only to admin or teachers assigned to that grade', () => {
  assert.equal(canManageMaterial('student', 3), false);
  assert.equal(canManageMaterial('parent', 3), false);
  assert.equal(canManageMaterial('teacher', 3, ['3A']), true);
  assert.equal(canManageMaterial('teacher', 4, ['3A']), false);
  assert.equal(canManageMaterial('admin', 6), true);
});

test('groupMaterialsByChapter orders chapters and subchapters cleanly', () => {
  const grouped = groupMaterialsByChapter([
    makeMaterial({ materialId: 'm2', chapterNumber: 2, chapterTitle: 'Geometri', subchapterOrder: 1 }),
    makeMaterial({ materialId: 'm1b', chapterNumber: 1, chapterTitle: 'Bilangan', subchapterOrder: 2 }),
    makeMaterial({ materialId: 'm1a', chapterNumber: 1, chapterTitle: 'Bilangan', subchapterOrder: 1 }),
  ]);

  assert.equal(grouped.length, 2);
  assert.equal(grouped[0].chapterNumber, 1);
  assert.deepEqual(
    grouped[0].subchapters.map((s) => s.materialId),
    ['m1a', 'm1b']
  );
  assert.equal(grouped[1].chapterNumber, 2);
});

test('toSafeYoutubeEmbedUrl converts valid YouTube links and rejects unsafe URLs', () => {
  assert.equal(
    toSafeYoutubeEmbedUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ'),
    'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0'
  );
  assert.equal(
    toSafeYoutubeEmbedUrl('https://youtu.be/dQw4w9WgXcQ'),
    'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0'
  );
  assert.equal(toSafeYoutubeEmbedUrl('javascript:alert(1)'), null);
  assert.equal(toSafeYoutubeEmbedUrl('http://youtube.com/watch?v=dQw4w9WgXcQ'), null);
});

test('validateLearningMaterialInput catches invalid subject, unsafe videoUrl, and bad practice index', () => {
  const badInput: LearningMaterialInput = {
    subjectId: 'unknown-subject',
    grade: 9,
    chapterNumber: 1,
    chapterTitle: 'A',
    subchapterOrder: 1,
    subchapterTitle: 'B',
    title: 'Hi',
    explanation: 'Pendek',
    illustrationKey: 'matematika',
    exampleQuestion: '?',
    exampleSteps: [],
    exampleAnswer: '',
    videoUrl: 'javascript:alert(1)',
    summaryPoints: [],
    practicePrompt: '?',
    practiceOptions: ['Satu saja'],
    practiceCorrectIndex: 3,
    practiceFeedbackCorrect: 'Ok',
    practiceFeedbackRetry: 'No',
    published: true,
    allowedClassCodes: [],
  };

  const result = validateLearningMaterialInput(badInput);
  assert.equal(result.valid, false);
  assert.ok(result.errors.subjectId);
  assert.ok(result.errors.grade);
  assert.ok(result.errors.videoUrl);
  assert.ok(result.errors.practiceOptions);
  assert.ok(result.errors.practiceCorrectIndex);

  const goodInput: LearningMaterialInput = {
    ...makeMaterial(),
  };
  assert.equal(validateLearningMaterialInput(goodInput).valid, true);
});

test('mergeCloudAndCatalogMaterials overrides catalog items with cloud edits and honors deletions', () => {
  const cat = [makeMaterial({ materialId: 'm1', title: 'Versi Katalog' }), makeMaterial({ materialId: 'm2' })];
  const cloud = [
    makeMaterial({ materialId: 'm1', title: 'Versi Guru Cloud', source: 'cloud' }),
    makeMaterial({ materialId: 'm3', title: 'Materi Baru Guru', source: 'cloud' }),
  ];

  const merged = mergeCloudAndCatalogMaterials(cat, cloud, new Set(['m2']));
  assert.equal(merged.length, 2);
  assert.equal(merged.find((m) => m.materialId === 'm1')?.title, 'Versi Guru Cloud');
  assert.equal(merged.find((m) => m.materialId === 'm2'), undefined);
  assert.ok(merged.find((m) => m.materialId === 'm3'));

  const newId = generateMaterialId('matematika', 3, 'Perkalian Bersusun!');
  assert.match(newId, /^[a-zA-Z0-9_-]+$/);
});
