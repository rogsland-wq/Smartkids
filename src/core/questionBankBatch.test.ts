import test from 'node:test';
import assert from 'node:assert/strict';
import {
  chunkIds,
  getDeletedQuestionsStorageKey,
  partitionQuestionsForDeleteAll,
} from './questionBankBatch';
import type { AssessmentQuestionRecord } from '../types/app';

function makeQuestion(
  questionId: string,
  authorId: string
): AssessmentQuestionRecord {
  return {
    questionId,
    subjectId: 'matematika',
    grade: 4,
    chapterTitle: 'Bab 1',
    subchapterTitle: 'Subbab 1',
    type: 'multiple-choice',
    difficulty: 'mudah',
    weight: 10,
    question: `Pertanyaan ${questionId}`,
    storyContext: '',
    imageKey: '',
    options: ['A', 'B', 'C', 'D'],
    matchingLeft: [],
    matchingRight: [],
    answerKey: { correctIndex: 0 },
    explanation: 'Pembahasan',
    published: true,
    accessKeys: ['PUB_G4_ALL'],
    authorId,
    authorName: 'Penguji',
    updatedAtMs: 1000,
  };
}

test('chunkIds splits arrays into bounded Firestore batch chunks', () => {
  const ids = Array.from({ length: 10 }, (_, idx) => `q_${idx}`);
  assert.deepEqual(chunkIds(ids, 4), [
    ['q_0', 'q_1', 'q_2', 'q_3'],
    ['q_4', 'q_5', 'q_6', 'q_7'],
    ['q_8', 'q_9'],
  ]);
  assert.deepEqual(chunkIds([], 4), []);
  assert.equal(chunkIds(ids, 0).length, 10);
});

test('partitionQuestionsForDeleteAll separates owned cloud, other cloud, and catalog questions', () => {
  const cloudQuestions = [
    makeQuestion('cloud_mine_1', 'parent_1'),
    makeQuestion('cloud_mine_2', 'parent_1'),
    makeQuestion('cloud_other_1', 'parent_2'),
  ];
  const mergedQuestions = [
    ...cloudQuestions,
    makeQuestion('catalog_1', 'system'),
    makeQuestion('local_1', 'parent_1'),
  ];

  const plan = partitionQuestionsForDeleteAll({
    mergedQuestions,
    cloudQuestions,
    actorUid: 'parent_1',
  });

  assert.deepEqual(plan.cloudOwnedIds, ['cloud_mine_1', 'cloud_mine_2']);
  assert.deepEqual(plan.cloudOtherIds, ['cloud_other_1']);
  assert.deepEqual(plan.localAndCatalogIdsToHide, [
    'cloud_mine_1',
    'cloud_mine_2',
    'catalog_1',
    'local_1',
  ]);
  assert.equal(plan.removableCount, 4);
});

test('getDeletedQuestionsStorageKey scopes persistence per user UID', () => {
  assert.equal(getDeletedQuestionsStorageKey('uid_abc'), 'ska_deleted_questions_uid_abc');
  assert.equal(getDeletedQuestionsStorageKey('  '), 'ska_deleted_questions_guest');
});
