import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canAccessPage,
  filterChildrenForParent,
  getAccessDeniedReason,
  normalizeActiveRole,
  resolveActiveParentChildId,
  translateAuthError,
  validateLoginEmailPassword,
  validateNewPassword,
  validateParentRegistration,
  validatePasswordResetEmail,
  validateStudentRegistration,
} from './rbac';
import type { ParentChildSummary } from '../types/app';

test('RBAC grants STUDENT access to all child features and blocks parent/removed routes', () => {
  assert.equal(canAccessPage('student', 'student-dashboard', true), true);
  assert.equal(canAccessPage('student', 'learning-world', true), true);
  assert.equal(canAccessPage('student', 'edu-games', true), true);
  assert.equal(canAccessPage('student', 'quiz', true), true);
  assert.equal(canAccessPage('student', 'student-progress', true), true);
  assert.equal(canAccessPage('student', 'study-schedule', true), true);

  assert.equal(canAccessPage('student', 'parent-dashboard', true), false);
  assert.equal(canAccessPage('student', 'question-bank', true), false);
  assert.equal(canAccessPage('student', 'teacher-dashboard', true), false);
  assert.equal(canAccessPage('student', 'admin-dashboard', true), false);
});

test('RBAC grants PARENT access to Pantau Anak, Upload Soal, and Jadwal Belajar while blocking removed teacher/admin dashboards', () => {
  assert.equal(canAccessPage('parent', 'parent-dashboard', true), true);
  assert.equal(canAccessPage('parent', 'question-bank', true), true);
  assert.equal(canAccessPage('parent', 'study-schedule', true), true);
  assert.equal(canAccessPage('parent', 'student-progress', true), true);
  assert.equal(canAccessPage('parent', 'learning-world', true), true);

  assert.equal(canAccessPage('parent', 'student-dashboard', true), false);
  assert.equal(canAccessPage('parent', 'edu-games', true), false);
  assert.equal(canAccessPage('parent', 'teacher-dashboard', true), false);
  assert.equal(canAccessPage('parent', 'admin-dashboard', true), false);
});

test('normalizeActiveRole maps legacy teacher/admin safely to parent and keeps student', () => {
  assert.equal(normalizeActiveRole('student'), 'student');
  assert.equal(normalizeActiveRole('parent'), 'parent');
  assert.equal(normalizeActiveRole('teacher'), 'parent');
  assert.equal(normalizeActiveRole('admin'), 'parent');
  assert.equal(canAccessPage('teacher', 'teacher-dashboard', true), false);
  assert.equal(canAccessPage('admin', 'admin-dashboard', true), false);
});

test('RBAC blocks unauthenticated access to any protected dashboard', () => {
  assert.equal(canAccessPage(null, 'splash', false), true);
  assert.equal(canAccessPage(null, 'login', false), true);
  assert.equal(canAccessPage(null, 'register', false), true);
  assert.equal(canAccessPage(null, 'student-dashboard', false), false);
  assert.equal(canAccessPage(null, 'parent-dashboard', false), false);
  assert.equal(canAccessPage(null, 'edu-games', false), false);
  assert.equal(canAccessPage(null, 'study-schedule', false), false);
  assert.ok(getAccessDeniedReason('student', 'question-bank').includes('Orang Tua'));
});

test('filterChildrenForParent returns only linked children', () => {
  const children = [
    { id: 'child-bima', name: 'Bima' },
    { id: 'child-naila', name: 'Naila' },
  ] as ParentChildSummary[];
  const filtered = filterChildrenForParent(children, ['child-bima']);
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].id, 'child-bima');
  assert.equal(filterChildrenForParent(children, []).length, 0);
});

test('validateStudentRegistration validates all 7 required student fields', () => {
  const invalid = validateStudentRegistration({
    fullName: 'A',
    username: 'a!',
    email: 'invalid',
    password: '123',
    birthDate: '',
    grade: 9,
    avatarId: 'explorer',
  });
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.fullName);
  assert.ok(invalid.errors.username);
  assert.ok(invalid.errors.email);
  assert.ok(invalid.errors.password);
  assert.ok(invalid.errors.birthDate);
  assert.ok(invalid.errors.grade);

  const valid = validateStudentRegistration({
    fullName: 'Raka Aditya',
    username: 'raka_kelas4',
    email: 'raka@smartkids.id',
    password: 'Password123',
    birthDate: '2016-05-12',
    grade: 4,
    avatarId: 'explorer',
  });
  assert.equal(valid.valid, true);
});

test('validateParentRegistration validates WhatsApp number and allows optional childLinkCode', () => {
  const badParent = validateParentRegistration({
    fullName: 'Budi Santoso',
    whatsappNumber: '123',
    email: 'budi@email.com',
    password: 'Password123',
  });
  assert.equal(badParent.valid, false);
  assert.ok(badParent.errors.whatsappNumber);

  const validParent = validateParentRegistration({
    fullName: 'Budi Santoso',
    whatsappNumber: '0812 3456 7890',
    email: 'budi@email.com',
    password: 'Password123',
  });
  assert.equal(validParent.valid, true);

  const badCodeParent = validateParentRegistration({
    fullName: 'Budi Santoso',
    whatsappNumber: '081234567890',
    email: 'budi@email.com',
    password: 'Password123',
    childLinkCode: '12',
  });
  assert.equal(badCodeParent.valid, false);
  assert.ok(badCodeParent.errors.childLinkCode);
});

test('resolveActiveParentChildId keeps valid selection and falls back safely for multiple children', () => {
  const children = [
    { id: 'child-1', name: 'Raka', grade: 4 },
    { id: 'child-2', name: 'Nayla', grade: 2 },
  ] as ParentChildSummary[];
  assert.equal(resolveActiveParentChildId(children, 'child-2'), 'child-2');
  assert.equal(resolveActiveParentChildId(children, 'missing-id'), 'child-1');
  assert.equal(resolveActiveParentChildId(children, ''), 'child-1');
  assert.equal(resolveActiveParentChildId([], 'child-1'), '');
});

test('validateLoginEmailPassword, validatePasswordResetEmail, validateNewPassword, translateAuthError', () => {
  assert.equal(validateLoginEmailPassword('bukan-email', '123').valid, false);
  assert.equal(validateLoginEmailPassword('bima@smartkids.id', 'belajar123').valid, true);
  assert.equal(validatePasswordResetEmail('bima@smartkids.id').valid, true);
  assert.equal(validateNewPassword('Password123', 'Beda123').valid, false);
  assert.equal(validateNewPassword('Password123', 'Password123').valid, true);
  assert.equal(
    translateAuthError('auth/invalid-credential'),
    'Alamat email belum terdaftar. Mohon periksa kembali penulisan email Anda, atau silakan Daftar terlebih dahulu.'
  );
  assert.ok(
    !translateAuthError('{"error":"Missing or insufficient permissions.","operationType":"write"}').includes('{')
  );
  assert.ok(translateAuthError('auth/email-already-in-use').includes('sudah terdaftar'));
});
