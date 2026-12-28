import type { AvatarId } from '../types/app';
import { generateStudentLinkCode } from './rbac';

export interface RawStudentInitConfig {
  uid: string;
  fullName?: string | null;
  email?: string | null;
  schoolName?: string | null;
  motto?: string | null;
  avatarId?: string | null;
  username?: string | null;
  birthDate?: string | null;
  grade?: number | null;
  classCode?: string | null;
  linkCode?: string | null;
}

export interface SanitizedStudentInitFields {
  uid: string;
  fullName: string;
  email: string;
  schoolName: string;
  motto: string;
  avatarId: AvatarId;
  username: string;
  birthDate: string;
  grade: number;
  classCode: string;
  linkCode: string;
}

const VALID_AVATARS: ReadonlySet<string> = new Set(['explorer', 'scholar', 'robot']);
const CLASS_CODE_PATTERN = /^[A-Z0-9-]{2,12}$/;
const LINK_CODE_PATTERN = /^SKA-[A-Z0-9-]{2,20}$/;
const BIRTH_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const USERNAME_PATTERN = /^[a-zA-Z0-9_]{3,32}$/;

function clampText(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

export function sanitizeAvatarId(raw?: string | null, fallback: AvatarId = 'explorer'): AvatarId {
  if (raw && VALID_AVATARS.has(raw)) {
    return raw as AvatarId;
  }
  return fallback;
}

export function sanitizeStudentUsername(raw: string | null | undefined, fallbackUid: string): string {
  const cleaned = (raw ?? '').replace(/[^a-zA-Z0-9_]/g, '').slice(0, 32);
  if (USERNAME_PATTERN.test(cleaned)) {
    return cleaned;
  }
  const uidPart = fallbackUid.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8) || 'ska01';
  const generated = `siswa_${uidPart}`.slice(0, 32);
  return USERNAME_PATTERN.test(generated) ? generated : 'siswa_ska';
}

export function sanitizeGrade(raw?: number | null): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const floored = Math.floor(raw);
    if (floored >= 1 && floored <= 6) {
      return floored;
    }
  }
  return 4;
}

export function sanitizeClassCode(raw: string | null | undefined, grade: number): string {
  const normalized = (raw ?? '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 12);
  if (CLASS_CODE_PATTERN.test(normalized)) {
    return normalized;
  }
  return `${grade}A`;
}

export function sanitizeLinkCode(
  raw: string | null | undefined,
  username: string,
  grade: number
): string {
  const normalized = (raw ?? '').trim().toUpperCase().slice(0, 24);
  if (normalized.length >= 6 && normalized.length <= 24 && LINK_CODE_PATTERN.test(normalized)) {
    return normalized;
  }
  const generated = generateStudentLinkCode(username, grade).toUpperCase().slice(0, 24);
  if (generated.length >= 6 && generated.length <= 24 && LINK_CODE_PATTERN.test(generated)) {
    return generated;
  }
  return `SKA-SISWA-${grade}01`;
}

/**
 * Menghasilkan kode penghubung alternatif yang lebih acak saat terjadi tabrakan kode di /studentLinkCodes.
 */
export function generateRetryStudentLinkCode(
  username: string,
  grade: number,
  uid: string,
  attempt: number
): string {
  const prefix = username
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, 4)
    .padEnd(3, 'X');
  const uidTail = uid.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(-3).padEnd(3, 'Z');
  const rand = Math.floor(10 + Math.random() * 89);
  const candidate = `SKA-${prefix}-${grade}${uidTail}${attempt}${rand}`.slice(0, 24);
  return LINK_CODE_PATTERN.test(candidate) ? candidate : `SKA-SKA-${grade}${rand}${attempt}`;
}

/**
 * Memastikan seluruh field profil siswa baru memenuhi 100% constraint firebase-blueprint.json & firestore.rules
 * sebelum dikirim ke /users, /studentLinkCodes, dan /studentProgress.
 */
export function sanitizeStudentInitFields(
  input: RawStudentInitConfig,
  defaultSchoolName = 'SD Nusantara Ceria'
): SanitizedStudentInitFields {
  const grade = sanitizeGrade(input.grade);
  const rawName = clampText(input.fullName ?? '', 80);
  const fullName = rawName.length >= 2 ? rawName : 'Penjelajah Cilik';

  const rawEmail = clampText(input.email ?? '', 160);
  const email = rawEmail.length >= 5 ? rawEmail : `user_${input.uid.slice(0, 8)}@smartkids.local`;

  const rawSchool = clampText(input.schoolName ?? '', 100);
  const schoolName = rawSchool.length >= 2 ? rawSchool : clampText(defaultSchoolName, 100);

  const motto = clampText(input.motto ?? 'Semangat belajar setiap hari!', 160);
  const avatarId = sanitizeAvatarId(input.avatarId, 'explorer');
  const username = sanitizeStudentUsername(input.username ?? fullName, input.uid);
  const birthDate =
    input.birthDate && BIRTH_DATE_PATTERN.test(input.birthDate.trim())
      ? input.birthDate.trim()
      : '2016-05-12';
  const classCode = sanitizeClassCode(input.classCode, grade);
  const linkCode = sanitizeLinkCode(input.linkCode, username, grade);

  return {
    uid: input.uid,
    fullName,
    email,
    schoolName,
    motto,
    avatarId,
    username,
    birthDate,
    grade,
    classCode,
    linkCode,
  };
}

/**
 * Mendeteksi apakah error Firestore disebabkan oleh penolakan izin (permission-denied),
 * yang juga dapat muncul sementara saat token email_verified baru selesai diperbarui.
 */
export function isFirestorePermissionDenied(error: unknown): boolean {
  if (!error) return false;
  if (typeof error === 'object' && 'code' in error) {
    const code = String((error as { code?: unknown }).code ?? '').toLowerCase();
    if (code.includes('permission-denied')) return true;
  }
  const msg = (error instanceof Error ? error.message : String(error)).toLowerCase();
  return msg.includes('missing or insufficient permissions') || msg.includes('permission-denied');
}
