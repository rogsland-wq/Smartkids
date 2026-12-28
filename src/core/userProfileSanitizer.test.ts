import test from 'node:test';
import assert from 'node:assert/strict';
import {
  generateRetryStudentLinkCode,
  isFirestorePermissionDenied,
  sanitizeStudentInitFields,
} from './userProfileSanitizer';

test('sanitizeStudentInitFields enforces every firestore.rules User/StudentLinkCode/StudentProgress constraint', () => {
  const sanitized = sanitizeStudentInitFields({
    uid: 'TY92Jzym3ohVlXYqhkSD8mzwBFl1',
    fullName: '  R  ',
    email: 'rogsislandgarage@gmail.com',
    schoolName: ' ',
    motto: 'A'.repeat(250),
    avatarId: 'invalid-avatar',
    username: 'a!',
    birthDate: '12/05/2016',
    grade: 9,
    classCode: '4a!!',
    linkCode: 'bad-code',
  });

  assert.ok(sanitized.fullName.length >= 2 && sanitized.fullName.length <= 80);
  assert.ok(sanitized.email.length >= 5 && sanitized.email.length <= 160);
  assert.ok(sanitized.schoolName.length >= 2 && sanitized.schoolName.length <= 100);
  assert.ok(sanitized.motto.length <= 160);
  assert.ok(['explorer', 'scholar', 'robot'].includes(sanitized.avatarId));
  assert.match(sanitized.username, /^[a-zA-Z0-9_]{3,32}$/);
  assert.match(sanitized.birthDate, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(Number.isInteger(sanitized.grade) && sanitized.grade >= 1 && sanitized.grade <= 6);
  assert.match(sanitized.classCode, /^[A-Z0-9-]{2,12}$/);
  assert.match(sanitized.linkCode, /^SKA-[A-Z0-9-]{2,20}$/);
  assert.ok(sanitized.linkCode.length >= 6 && sanitized.linkCode.length <= 24);
});

test('sanitizeStudentInitFields preserves valid student fields without mutating valid values', () => {
  const sanitized = sanitizeStudentInitFields({
    uid: 'TY92Jzym3ohVlXYqhkSD8mzwBFl1',
    fullName: 'Bima Pratama',
    email: 'bima@smartkids.id',
    schoolName: 'SD Nusantara Ceria',
    motto: 'Semangat belajar Matematika!',
    avatarId: 'scholar',
    username: 'bima_kelas4',
    birthDate: '2016-04-14',
    grade: 4,
    classCode: '4A',
    linkCode: 'SKA-BIMA-412',
  });

  assert.equal(sanitized.fullName, 'Bima Pratama');
  assert.equal(sanitized.username, 'bima_kelas4');
  assert.equal(sanitized.birthDate, '2016-04-14');
  assert.equal(sanitized.grade, 4);
  assert.equal(sanitized.classCode, '4A');
  assert.equal(sanitized.linkCode, 'SKA-BIMA-412');
  assert.equal(sanitized.avatarId, 'scholar');
});

test('generateRetryStudentLinkCode always complies with firestore.rules linkCode regex and bounds', () => {
  for (let attempt = 1; attempt <= 5; attempt += 1) {
    const code = generateRetryStudentLinkCode('rogs_user', 5, 'TY92Jzym3ohVlXYqhkSD8mzwBFl1', attempt);
    assert.match(code, /^SKA-[A-Z0-9-]+$/);
    assert.ok(code.length >= 6 && code.length <= 24);
  }
});

test('isFirestorePermissionDenied recognizes FirebaseError codes and wrapped messages', () => {
  assert.equal(isFirestorePermissionDenied({ code: 'permission-denied', message: 'Denied' }), true);
  assert.equal(isFirestorePermissionDenied(new Error('Missing or insufficient permissions.')), true);
  assert.equal(isFirestorePermissionDenied(new Error('network timeout')), false);
  assert.equal(isFirestorePermissionDenied(null), false);
});
