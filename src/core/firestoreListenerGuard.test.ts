import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildVerifiedParentChildIds,
  createListenerRegistry,
  isConfirmedParentLinkDoc,
  isValidUploadedFileId,
  shouldIgnoreStaleListenerError,
  shouldTreatUploadedFileDeleteAsAlreadyRemoved,
} from './firestoreListenerGuard';

test('isConfirmedParentLinkDoc rejects pending local writes (latency compensation)', () => {
  assert.equal(
    isConfirmedParentLinkDoc({
      docId: 'parentA_student1',
      parentUid: 'parentA',
      studentId: 'student1',
      hasPendingWrites: true,
    }),
    false
  );
});

test('isConfirmedParentLinkDoc rejects mismatched composite document IDs', () => {
  assert.equal(
    isConfirmedParentLinkDoc({
      docId: 'randomDocId',
      parentUid: 'parentA',
      studentId: 'student1',
      hasPendingWrites: false,
    }),
    false
  );
  assert.equal(
    isConfirmedParentLinkDoc({
      docId: 'parentB_student1',
      parentUid: 'parentA',
      studentId: 'student1',
      hasPendingWrites: false,
    }),
    false
  );
});

test('isConfirmedParentLinkDoc accepts server-confirmed parentUid_studentId link', () => {
  assert.equal(
    isConfirmedParentLinkDoc({
      docId: '029J0FSt9iaNNE9GPiYiaH239mK2_6wiaaXM8UnfgtpWTIv2ZTonKcOC2',
      parentUid: '029J0FSt9iaNNE9GPiYiaH239mK2',
      studentId: '6wiaaXM8UnfgtpWTIv2ZTonKcOC2',
      hasPendingWrites: false,
    }),
    true
  );
});

test('shouldIgnoreStaleListenerError ignores errors after logout, account switch, or disposal', () => {
  assert.equal(
    shouldIgnoreStaleListenerError({
      expectedUid: 'uidA',
      currentUid: null,
      isDisposed: false,
    }),
    true
  );
  assert.equal(
    shouldIgnoreStaleListenerError({
      expectedUid: 'uidA',
      currentUid: 'uidB',
      isDisposed: false,
    }),
    true
  );
  assert.equal(
    shouldIgnoreStaleListenerError({
      expectedUid: 'uidA',
      currentUid: 'uidA',
      isDisposed: true,
    }),
    true
  );
});

test('shouldIgnoreStaleListenerError preserves genuine errors for the active user', () => {
  assert.equal(
    shouldIgnoreStaleListenerError({
      expectedUid: '029J0FSt9iaNNE9GPiYiaH239mK2',
      currentUid: '029J0FSt9iaNNE9GPiYiaH239mK2',
      isDisposed: false,
    }),
    false
  );
});

test('buildVerifiedParentChildIds deduplicates, filters invalid IDs, sorts, and caps at 10', () => {
  const result = buildVerifiedParentChildIds([
    'child_b',
    '',
    'child_a',
    'child_b',
    'bad/path',
    'child_c',
  ]);
  assert.deepEqual(result, ['child_a', 'child_b', 'child_c']);

  const many = Array.from({ length: 15 }, (_, idx) => `student_${String(idx).padStart(2, '0')}`);
  assert.equal(buildVerifiedParentChildIds(many).length, 10);
});

test('createListenerRegistry tracks, deduplicates, and tears down all active listeners', () => {
  const registry = createListenerRegistry();
  let callsA = 0;
  let callsB = 0;

  const unsubA = registry.register(() => {
    callsA += 1;
  });
  registry.register(() => {
    callsB += 1;
  });

  assert.equal(registry.size(), 2);
  unsubA();
  unsubA();
  assert.equal(callsA, 1);
  assert.equal(registry.size(), 1);

  registry.teardownAll();
  assert.equal(callsB, 1);
  assert.equal(registry.size(), 0);
});

test('isValidUploadedFileId validates safe Firestore uploaded_files IDs', () => {
  assert.equal(isValidUploadedFileId('qfile_1798090398330_qp1mdy'), true);
  assert.equal(isValidUploadedFileId('ab'), false);
  assert.equal(isValidUploadedFileId('bad/path/id'), false);
  assert.equal(isValidUploadedFileId('has spaces'), false);
  assert.equal(isValidUploadedFileId(''), false);
});

test('shouldTreatUploadedFileDeleteAsAlreadyRemoved handles only confirmed missing owned records', () => {
  assert.equal(
    shouldTreatUploadedFileDeleteAsAlreadyRemoved({
      isPermissionDenied: true,
      knownOwnedByCurrentUser: true,
      existsInOwnerCloudList: false,
    }),
    true
  );
  assert.equal(
    shouldTreatUploadedFileDeleteAsAlreadyRemoved({
      isPermissionDenied: true,
      knownOwnedByCurrentUser: true,
      existsInOwnerCloudList: true,
    }),
    false
  );
  assert.equal(
    shouldTreatUploadedFileDeleteAsAlreadyRemoved({
      isPermissionDenied: true,
      knownOwnedByCurrentUser: false,
      existsInOwnerCloudList: false,
    }),
    false
  );
  assert.equal(
    shouldTreatUploadedFileDeleteAsAlreadyRemoved({
      isPermissionDenied: false,
      knownOwnedByCurrentUser: true,
      existsInOwnerCloudList: false,
    }),
    false
  );
});

