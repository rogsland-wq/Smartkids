import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type Query,
  type QuerySnapshot,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import { calculateOverallMastery } from '../core/learningEngine';
import {
  buildParentChildSummaryFromCloud,
  deriveStudentFocusTopic,
  formatRelativeTimeId,
  hydrateMissionsFromCloud,
  hydrateSubjectsFromCloud,
  hydrateWeeklyStudyFromCloud,
  serializeMissionsToCloud,
  serializeSubjectsToCloud,
  serializeWeeklyStudyToCloud,
} from '../core/progressSync';
import {
  calculateAssessedAcademicSummary,
  createFreshStudentMissions,
  createFreshStudentSubjects,
  createFreshWeeklyStudy,
} from '../core/studentDashboardEngine';
import { generateStudentLinkCode, normalizeActiveRole, translateAuthError } from '../core/rbac';
import { sortStudySchedules, validateStudyScheduleInput } from '../core/studyScheduleEngine';
import {
  generateRetryStudentLinkCode,
  isFirestorePermissionDenied,
  sanitizeStudentInitFields,
} from '../core/userProfileSanitizer';
import {
  buildVerifiedParentChildIds,
  createListenerRegistry,
  isConfirmedParentLinkDoc,
  isValidUploadedFileId,
  shouldIgnoreStaleListenerError,
  shouldTreatUploadedFileDeleteAsAlreadyRemoved,
} from '../core/firestoreListenerGuard';
import {
  DEMO_INVITATION_CODES,
  DEMO_STAGE_INFO,
  INITIAL_ADMIN_CURRICULUM,
  INITIAL_MISSIONS,
  INITIAL_SUBJECTS,
} from '../demo/demoData';
import {
  buildAccessKeys,
  extractAllowedGradesFromClasses,
  generateMaterialId,
  validateLearningMaterialInput,
} from '../core/materialEngine';
import {
  computeQuestionAccessKeys,
  generateQuestionId,
  validateAssessmentQuestionInput,
} from '../core/assessmentEngine';
import { chunkIds } from '../core/questionBankBatch';
import type {
  AdminGradeCurriculum,
  AssessmentAnswerKey,
  AssessmentDifficulty,
  AssessmentMode,
  AssessmentQuestionInput,
  AssessmentQuestionRecord,
  AssessmentQuestionType,
  AssessmentResultRecord,
  AssessmentReviewStatus,
  AssessmentSessionRecord,
  AssessmentSubmissionRecord,
  AvatarId,
  ClassAnnouncement,
  DiagnosisThresholdConfig,
  DiagnosisThresholdValues,
  EssayRubricGradeEntry,
  EssayRubricItem,
  ExamPolicyConfig,
  ExamResultPolicy,
  ExamScheduleInput,
  ExamScheduleRecord,
  ExamScheduleStatus,
  InvitationCodeInfo,
  LearningDiagnosisRecord,
  LearningMaterialInput,
  LearningMaterialRecord,
  LearningMission,
  ParentChildSummary,
  ParentRegisterInput,
  RecentActivity,
  StudentAnswerValue,
  StudentProfileData,
  StudentRegisterInput,
  StudyDayOfWeek,
  StudyScheduleActivityType,
  StudyScheduleInput,
  StudyScheduleItem,
  SubchapterScoreItem,
  SubjectData,
  SupportedUploadFormat,
  TeacherRegisterInput,
  TeacherStudentItem,
  UploadedFileRecord,
  UserAccountInfo,
  UserPreferences,
  UserRole,
  WeeklyStudyDay,
} from '../types/app';

export interface AuthOperationResult {
  ok: boolean;
  user?: UserAccountInfo;
  message?: string;
  needsEmailConfirmation?: boolean;
  createdChildRecord?: ParentChildSummary;
}

export interface GoogleRegisterIntent {
  role: 'student' | 'parent' | 'teacher-admin';
  fullName?: string;
  username?: string;
  birthDate?: string;
  grade?: number;
  avatarId?: AvatarId;
  childLinkCode?: string;
  schoolInviteCode?: string;
}

export interface CloudStudentProgressPayload {
  totalXp: number;
  totalStars: number;
  streakDays: number;
  dailyLimitMinutes: number;
  grade: number;
  classCode: string;
  avatarId: AvatarId;
  studentName: string;
  linkCode: string;
  subjects: SubjectData[];
  missions: LearningMission[];
  weeklyStudy: WeeklyStudyDay[];
}

interface PendingEmailProfile {
  role: UserRole;
  fullName: string;
  username?: string;
  birthDate?: string;
  grade?: number;
  classCode?: string;
  avatarId: AvatarId;
  linkCode?: string;
  schoolCode?: string;
  assignedClasses?: string[];
  schoolName: string;
  motto: string;
  childLinkCode?: string;
  childStudentId?: string;
}

const PENDING_REG_STORAGE_KEY = 'ska_pending_email_reg_v1';

// Temporary bridge ONLY for non-sensitive profile metadata while an Email/Password registrant verifies their email.
// Passwords are NEVER stored here or anywhere in Firestore/localStorage.
const pendingEmailRegistration = new Map<string, PendingEmailProfile>();
const pendingByEmail = new Map<string, PendingEmailProfile>();

function preRegisterPendingByEmail(email: string, profile: PendingEmailProfile): void {
  pendingByEmail.set(email.trim().toLowerCase(), profile);
}

function savePendingRegistration(uid: string, profile: PendingEmailProfile, email?: string): void {
  pendingEmailRegistration.set(uid, profile);
  if (email) {
    pendingByEmail.set(email.trim().toLowerCase(), profile);
  }
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(PENDING_REG_STORAGE_KEY);
      const parsed: Record<string, PendingEmailProfile> = raw ? JSON.parse(raw) : {};
      parsed[uid] = profile;
      window.localStorage.setItem(PENDING_REG_STORAGE_KEY, JSON.stringify(parsed));
    }
  } catch {
    // Abaikan jika storage tidak tersedia di iframe terbatas
  }
}

function getPendingRegistration(uid: string, email?: string | null): PendingEmailProfile | undefined {
  const fromMem = pendingEmailRegistration.get(uid);
  if (fromMem) return fromMem;
  if (email) {
    const fromEmail = pendingByEmail.get(email.trim().toLowerCase());
    if (fromEmail) return fromEmail;
  }
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(PENDING_REG_STORAGE_KEY);
      if (!raw) return undefined;
      const parsed = JSON.parse(raw) as Record<string, PendingEmailProfile>;
      return parsed[uid];
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function clearPendingRegistration(uid: string, email?: string | null): void {
  pendingEmailRegistration.delete(uid);
  if (email) {
    pendingByEmail.delete(email.trim().toLowerCase());
  }
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(PENDING_REG_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Record<string, PendingEmailProfile>;
      delete parsed[uid];
      window.localStorage.setItem(PENDING_REG_STORAGE_KEY, JSON.stringify(parsed));
    }
  } catch {
    // Abaikan jika storage tidak tersedia
  }
}

function buildPendingRegistrationPayload(uid: string, profile: PendingEmailProfile): Record<string, unknown> {
  const safeName = clampString(profile.fullName || 'Pengguna SKA', 80);
  const payload: Record<string, unknown> = {
    uid,
    role: profile.role,
    fullName: safeName.length >= 2 ? safeName : 'Pengguna SKA',
    schoolName: clampString(profile.schoolName || DEMO_STAGE_INFO.schoolName, 100),
    motto: clampString(profile.motto || 'Semangat belajar setiap hari!', 160),
    avatarId: profile.avatarId,
    createdAt: serverTimestamp(),
  };

  if (profile.username && /^[a-zA-Z0-9_]{3,32}$/.test(profile.username)) {
    payload.username = profile.username;
  }
  if (profile.birthDate && /^\d{4}-\d{2}-\d{2}$/.test(profile.birthDate)) {
    payload.birthDate = profile.birthDate;
  }
  if (typeof profile.grade === 'number' && profile.grade >= 1 && profile.grade <= 6) {
    payload.grade = Math.floor(profile.grade);
  }
  if (profile.classCode && /^[A-Z0-9-]{2,12}$/.test(profile.classCode)) {
    payload.classCode = profile.classCode;
  }
  if (profile.linkCode && /^SKA-[A-Z0-9-]{2,20}$/.test(profile.linkCode)) {
    payload.linkCode = profile.linkCode;
  }
  if (profile.schoolCode && /^[A-Z0-9-]{4,32}$/.test(profile.schoolCode)) {
    payload.schoolCode = profile.schoolCode.toUpperCase();
  }
  if (profile.childLinkCode && /^SKA-[A-Z0-9-]{2,20}$/.test(profile.childLinkCode.toUpperCase())) {
    payload.childLinkCode = profile.childLinkCode.toUpperCase();
  }
  if (profile.childStudentId && /^[a-zA-Z0-9_-]{1,128}$/.test(profile.childStudentId)) {
    payload.childStudentId = profile.childStudentId;
  }
  if (Array.isArray(profile.assignedClasses) && profile.assignedClasses.length > 0) {
    payload.assignedClasses = profile.assignedClasses.slice(0, 12).map(String);
  }
  return payload;
}

async function savePendingRegistrationToCloud(uid: string, profile: PendingEmailProfile): Promise<void> {
  try {
    await setDoc(doc(db, 'pendingRegistrations', uid), buildPendingRegistrationPayload(uid, profile));
  } catch (error) {
    console.warn('Gagal menyimpan metadata pendaftaran sementara ke cloud:', error);
  }
}

async function fetchPendingRegistrationFromCloud(uid: string): Promise<PendingEmailProfile | undefined> {
  try {
    const snap = await getDoc(doc(db, 'pendingRegistrations', uid));
    if (!snap.exists()) return undefined;
    const d = snap.data() as Record<string, unknown>;
    const rawRole = String(d.role ?? '');
    if (rawRole !== 'student' && rawRole !== 'parent' && rawRole !== 'teacher' && rawRole !== 'admin') {
      return undefined;
    }
    const avatarId: AvatarId =
      d.avatarId === 'explorer' || d.avatarId === 'scholar' || d.avatarId === 'robot'
        ? d.avatarId
        : rawRole === 'student'
          ? 'explorer'
          : rawRole === 'parent'
            ? 'scholar'
            : 'robot';
    return {
      role: rawRole,
      fullName: typeof d.fullName === 'string' ? d.fullName : 'Pengguna SKA',
      schoolName: typeof d.schoolName === 'string' ? d.schoolName : DEMO_STAGE_INFO.schoolName,
      motto: typeof d.motto === 'string' ? d.motto : 'Semangat belajar setiap hari!',
      avatarId,
      username: typeof d.username === 'string' ? d.username : undefined,
      birthDate: typeof d.birthDate === 'string' ? d.birthDate : undefined,
      grade: typeof d.grade === 'number' ? d.grade : undefined,
      classCode: typeof d.classCode === 'string' ? d.classCode : undefined,
      linkCode: typeof d.linkCode === 'string' ? d.linkCode : undefined,
      schoolCode: typeof d.schoolCode === 'string' ? d.schoolCode : undefined,
      childLinkCode: typeof d.childLinkCode === 'string' ? d.childLinkCode : undefined,
      childStudentId: typeof d.childStudentId === 'string' ? d.childStudentId : undefined,
      assignedClasses: Array.isArray(d.assignedClasses) ? d.assignedClasses.map(String) : undefined,
    };
  } catch (error) {
    console.warn('Gagal membaca metadata pendaftaran sementara dari cloud:', error);
    return undefined;
  }
}

async function deletePendingRegistrationFromCloud(uid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'pendingRegistrations', uid));
  } catch {
    // Dokumen mungkin sudah terhapus atau tidak ada
  }
}

// Guard anti race-condition antara onAuthStateChanged dan signInWithGoogle/signInWithEmailPassword/register/refresh
let activeAuthFlowCount = 0;
const inFlightAccountLoads = new Map<string, Promise<UserAccountInfo>>();
const activeFirestoreListeners = createListenerRegistry();

function reportSnapshotError(
  expectedUid: string,
  isDisposed: () => boolean,
  error: unknown,
  operationType: OperationType,
  path: string
): void {
  if (
    shouldIgnoreStaleListenerError({
      expectedUid,
      currentUid: auth.currentUser?.uid,
      isDisposed: isDisposed(),
    })
  ) {
    return;
  }
  handleFirestoreError(error, operationType, path);
}

function subscribeManagedQuery(
  q: Query<DocumentData>,
  path: string,
  onSnap: (snap: QuerySnapshot<DocumentData>) => void
): Unsubscribe {
  const expectedUid = auth.currentUser?.uid ?? '';
  let disposed = false;
  const rawUnsub = onSnapshot(
    q,
    (snap) => {
      if (!disposed) {
        onSnap(snap);
      }
    },
    (error) => {
      reportSnapshotError(expectedUid, () => disposed, error, OperationType.LIST, path);
    }
  );
  return activeFirestoreListeners.register(() => {
    disposed = true;
    rawUnsub();
  });
}

async function runWithAuthFlowLock<T>(task: () => Promise<T>): Promise<T> {
  activeAuthFlowCount += 1;
  try {
    return await task();
  } finally {
    activeAuthFlowCount = Math.max(0, activeAuthFlowCount - 1);
  }
}

function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Memastikan JWT Firebase Auth milik pengguna sudah memuat klaim `email_verified: true`
 * sebelum Firestore Security Rules (`isVerifiedUser()`) mengevaluasi operasi tulis.
 */
async function ensureVerifiedAuthToken(firebaseUser: User): Promise<boolean> {
  if (!firebaseUser.emailVerified) {
    try {
      await reload(firebaseUser);
    } catch {
      // Abaikan gangguan jaringan sementara saat menyegarkan status verifikasi
    }
  }
  if (!firebaseUser.emailVerified) {
    return false;
  }
  try {
    const tokenResult = await firebaseUser.getIdTokenResult();
    if (tokenResult.claims.email_verified !== true) {
      await firebaseUser.getIdToken(true);
      await waitMs(200);
    }
  } catch {
    try {
      await firebaseUser.getIdToken(true);
      await waitMs(200);
    } catch {
      // Biarkan operasi tulis melaporkan error jika token benar-benar gagal disegarkan
    }
  }
  return true;
}

/**
 * Menjalankan penulisan Firestore yang mensyaratkan email terverifikasi, dengan 1x penyegaran token otomatis
 * bila stream Firestore masih memegang token JWT lama sebelum verifikasi email selesai.
 */
async function executeVerifiedFirestoreWrite(
  firebaseUser: User,
  writeAction: () => Promise<void>,
  operationType: OperationType,
  path: string
): Promise<void> {
  try {
    await writeAction();
  } catch (firstError) {
    if (firebaseUser.emailVerified && isFirestorePermissionDenied(firstError)) {
      try {
        await firebaseUser.getIdToken(true);
        await waitMs(350);
        await writeAction();
        return;
      } catch (retryError) {
        handleFirestoreError(retryError, operationType, path);
      }
    }
    handleFirestoreError(firstError, operationType, path);
  }
}

function sanitizeUsername(raw: string, fallbackUid: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_]/g, '').slice(0, 32);
  if (cleaned.length >= 3) return cleaned;
  return `siswa_${fallbackUid.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8)}`.slice(0, 32);
}

function clampString(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

function getFirebaseErrorCode(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error) {
    return String((error as { code?: unknown }).code ?? '');
  }
  return error instanceof Error ? error.message : String(error);
}

function extractTimestampMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as { toMillis: unknown }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

function mapFirestoreUserDoc(uid: string, data: Record<string, unknown>): UserAccountInfo {
  const rawRole = String(data.role ?? 'student');
  const parsedRaw: UserRole =
    rawRole === 'parent' || rawRole === 'teacher' || rawRole === 'admin' ? rawRole : 'student';
  const role: UserRole = normalizeActiveRole(parsedRaw);
  const avatarId: AvatarId =
    data.avatarId === 'explorer' || data.avatarId === 'scholar' || data.avatarId === 'robot'
      ? data.avatarId
      : role === 'student'
        ? 'explorer'
        : 'scholar';

  return {
    id: uid,
    name: typeof data.fullName === 'string' ? data.fullName : 'Pengguna Smart Kids',
    email: typeof data.email === 'string' ? data.email : '',
    role,
    username: typeof data.username === 'string' ? data.username : undefined,
    birthDate: typeof data.birthDate === 'string' ? data.birthDate : undefined,
    grade: typeof data.grade === 'number' ? data.grade : role === 'student' ? 4 : undefined,
    classCode: typeof data.classCode === 'string' ? data.classCode : undefined,
    linkCode: typeof data.linkCode === 'string' ? data.linkCode : undefined,
    linkedStudentIds: Array.isArray(data.linkedStudentIds) ? data.linkedStudentIds.map(String) : undefined,
    assignedClasses: Array.isArray(data.assignedClasses) ? data.assignedClasses.map(String) : undefined,
    school: typeof data.schoolName === 'string' ? data.schoolName : DEMO_STAGE_INFO.schoolName,
    avatarId,
    motto: typeof data.motto === 'string' ? data.motto : 'Semangat belajar setiap hari!',
  };
}

function mapFirestoreActivityDoc(id: string, data: Record<string, unknown>): RecentActivity {
  const actType: RecentActivity['activityType'] =
    data.activityType === 'Materi' || data.activityType === 'Misi' || data.activityType === 'Game'
      ? data.activityType
      : 'Kuis';
  return {
    id,
    title: typeof data.title === 'string' ? data.title : 'Aktivitas Belajar',
    subjectId: typeof data.subjectId === 'string' ? data.subjectId : 'matematika',
    subjectName: typeof data.subjectName === 'string' ? data.subjectName : 'Akademi',
    activityType: actType,
    scoreLabel: typeof data.scoreLabel === 'string' ? data.scoreLabel : '+50 XP',
    timeAgo: formatRelativeTimeId(extractTimestampMs(data.createdAt)),
    starsEarned: typeof data.starsEarned === 'number' ? data.starsEarned : 1,
    chapterId: typeof data.chapterId === 'string' ? data.chapterId : undefined,
  };
}

/**
 * Mencari kode undangan sekolah / administrator di Firestore (atau fallback daftar kode awal).
 */
export async function resolveSchoolInviteCode(code: string): Promise<{
  code: string;
  role: 'teacher' | 'admin';
  assignedClasses: string[];
  schoolName: string;
  label: string;
  fromFirestore: boolean;
} | null> {
  const normalized = code.trim().toUpperCase();
  if (!normalized || !/^[A-Z0-9-]+$/.test(normalized)) return null;

  if (auth.currentUser) {
    const path = `invitationCodes/${normalized}`;
    try {
      const snap = await getDoc(doc(db, 'invitationCodes', normalized));
      if (snap.exists()) {
        const d = snap.data();
        if (d.isActive === true) {
          return {
            code: String(d.code),
            role: d.targetRole === 'admin' ? 'admin' : 'teacher',
            assignedClasses: Array.isArray(d.assignedClasses) ? d.assignedClasses.map(String) : ['4A'],
            schoolName: String(d.schoolName ?? DEMO_STAGE_INFO.schoolName),
            label: String(d.label ?? 'Kode Sekolah Terverifikasi'),
            fromFirestore: true,
          };
        }
        return null;
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
    }
  }

  const demoMatch = DEMO_INVITATION_CODES.find((i) => i.code.toUpperCase() === normalized);
  if (!demoMatch) return null;
  return {
    ...demoMatch,
    fromFirestore: false,
  };
}

/**
 * Mencari 1 siswa secara presisi lewat /studentLinkCodes/{linkCode} di Cloud Firestore (tanpa data demo).
 */
export async function resolveChildByLinkCode(
  code: string,
  _extraChildren: ParentChildSummary[] = []
): Promise<{ child: ParentChildSummary; fromFirestore: boolean } | null> {
  const normalized = code.trim().toUpperCase();
  if (!normalized || !/^SKA-[A-Z0-9-]+$/.test(normalized)) return null;

  if (auth.currentUser) {
    const path = `studentLinkCodes/${normalized}`;
    try {
      const snap = await getDoc(doc(db, 'studentLinkCodes', normalized));
      if (snap.exists()) {
        const d = snap.data();
        const studentId = String(d.studentId);
        const child = buildParentChildSummaryFromCloud(
          studentId,
          {
            studentName: d.studentName,
            linkCode: d.linkCode ?? normalized,
            grade: d.grade,
            classCode: d.classCode,
            avatarId: d.avatarId,
            academicAverage: 0,
            masteryPercent: 0,
            dailyLimitMinutes: 45,
            streakDays: 0,
          },
          INITIAL_SUBJECTS,
          DEMO_STAGE_INFO.schoolName
        );
        return { child, fromFirestore: true };
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
    }
  }

  return null;
}

/**
 * Menyimpan dokumen profil pengguna baru (dan dokumen progres awal siswa) ke Firestore sesuai schema firebase-blueprint.json.
 */
async function persistNewUserProfileToFirestore(
  firebaseUser: User,
  config: PendingEmailProfile
): Promise<UserAccountInfo> {
  await ensureVerifiedAuthToken(firebaseUser);

  const uid = firebaseUser.uid;
  const rawEmail = clampString(firebaseUser.email ?? '', 160);
  const email = rawEmail.length >= 5 ? rawEmail : `user_${uid.slice(0, 8)}@smartkids.local`;
  const rawName = clampString(config.fullName || firebaseUser.displayName || 'Penjelajah Cilik', 80);
  const fullName = rawName.length >= 2 ? rawName : 'Pengguna SKA';
  const rawSchool = clampString(config.schoolName || DEMO_STAGE_INFO.schoolName, 100);
  const schoolName = rawSchool.length >= 2 ? rawSchool : DEMO_STAGE_INFO.schoolName;
  const motto = clampString(config.motto || 'Semangat belajar setiap hari!', 160);

  const userPayload: Record<string, unknown> = {
    uid,
    role: config.role,
    fullName,
    email,
    schoolName,
    motto,
    avatarId: config.avatarId,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (config.role === 'student') {
    const sanitized = sanitizeStudentInitFields(
      {
        uid,
        fullName,
        email,
        schoolName,
        motto,
        avatarId: config.avatarId,
        username: config.username ?? fullName,
        birthDate: config.birthDate,
        grade: config.grade,
        classCode: config.classCode,
        linkCode: config.linkCode,
      },
      DEMO_STAGE_INFO.schoolName
    );

    // Periksa apakah dokumen progres siswa sudah ada sebelumnya agar tidak menimpa/memicu aturan update
    let shouldCreateProgress = true;
    let resolvedLinkCode = sanitized.linkCode;
    try {
      const existingProgressSnap = await getDoc(doc(db, 'studentProgress', uid));
      if (existingProgressSnap.exists()) {
        shouldCreateProgress = false;
        const existingLinkCode = existingProgressSnap.data()?.linkCode;
        if (
          typeof existingLinkCode === 'string' &&
          existingLinkCode.length >= 6 &&
          existingLinkCode.length <= 24 &&
          /^SKA-[A-Z0-9-]+$/.test(existingLinkCode)
        ) {
          resolvedLinkCode = existingLinkCode;
        }
      }
    } catch {
      // Lanjutkan pembuatan baru jika pembacaan awal tidak tersedia
    }

    // Pastikan studentLinkCodes/{linkCode} tidak bentrok dengan dokumen lama atau siswa lain
    let shouldCreateLinkCode = true;
    for (let attempt = 0; attempt <= 4; attempt += 1) {
      const candidate =
        attempt === 0
          ? resolvedLinkCode
          : generateRetryStudentLinkCode(sanitized.username, sanitized.grade, uid, attempt);
      try {
        const linkSnap = await getDoc(doc(db, 'studentLinkCodes', candidate));
        if (!linkSnap.exists()) {
          resolvedLinkCode = candidate;
          shouldCreateLinkCode = true;
          break;
        }
        if (linkSnap.data()?.studentId === uid) {
          resolvedLinkCode = candidate;
          shouldCreateLinkCode = false;
          break;
        }
      } catch {
        resolvedLinkCode = candidate;
        break;
      }
    }

    userPayload.fullName = sanitized.fullName;
    userPayload.email = sanitized.email;
    userPayload.schoolName = sanitized.schoolName;
    userPayload.motto = sanitized.motto;
    userPayload.avatarId = sanitized.avatarId;
    userPayload.username = sanitized.username;
    userPayload.birthDate = sanitized.birthDate;
    userPayload.grade = sanitized.grade;
    userPayload.classCode = sanitized.classCode;
    userPayload.linkCode = resolvedLinkCode;

    // 1. Tulis profil utama /users/{uid}
    await executeVerifiedFirestoreWrite(
      firebaseUser,
      () => setDoc(doc(db, 'users', uid), userPayload),
      OperationType.CREATE,
      `users/${uid}`
    );

    // 2. Tulis indeks kode penghubung anak hanya bila belum ada
    if (shouldCreateLinkCode) {
      await executeVerifiedFirestoreWrite(
        firebaseUser,
        () =>
          setDoc(doc(db, 'studentLinkCodes', resolvedLinkCode), {
            linkCode: resolvedLinkCode,
            studentId: uid,
            studentName: sanitized.fullName,
            grade: sanitized.grade,
            classCode: sanitized.classCode,
            avatarId: sanitized.avatarId,
            createdAt: serverTimestamp(),
          }),
        OperationType.CREATE,
        `studentLinkCodes/${resolvedLinkCode}`
      );
    }

    // 3. Tulis dokumen progres belajar awal siswa hanya bila belum ada
    if (shouldCreateProgress) {
      const freshSubjects = createFreshStudentSubjects(INITIAL_SUBJECTS);
      const freshMissions = createFreshStudentMissions(INITIAL_MISSIONS);
      const freshWeekly = createFreshWeeklyStudy();

      await executeVerifiedFirestoreWrite(
        firebaseUser,
        () =>
          setDoc(doc(db, 'studentProgress', uid), {
            studentId: uid,
            studentName: sanitized.fullName,
            linkCode: resolvedLinkCode,
            grade: sanitized.grade,
            classCode: sanitized.classCode,
            avatarId: sanitized.avatarId,
            totalXp: 0,
            totalStars: 0,
            academicAverage: 0,
            masteryPercent: 0,
            completedMissions: 0,
            dailyLimitMinutes: 45,
            streakDays: 0,
            subjectStates: serializeSubjectsToCloud(freshSubjects),
            missionStates: serializeMissionsToCloud(freshMissions),
            weeklyStudy: serializeWeeklyStudyToCloud(freshWeekly),
            lastActivitySummary: '',
            updatedAt: serverTimestamp(),
          }),
        OperationType.CREATE,
        `studentProgress/${uid}`
      );
    }

    return mapFirestoreUserDoc(uid, userPayload);
  }

  if (config.role === 'parent') {
    const linkedStudentIds = config.childStudentId ? [config.childStudentId] : [];
    userPayload.linkedStudentIds = linkedStudentIds;

    await executeVerifiedFirestoreWrite(
      firebaseUser,
      () => setDoc(doc(db, 'users', uid), userPayload),
      OperationType.CREATE,
      `users/${uid}`
    );

    if (config.childLinkCode && config.childStudentId) {
      const linkId = `${uid}_${config.childStudentId}`;
      const linkPath = `parentLinks/${linkId}`;
      try {
        await executeVerifiedFirestoreWrite(
          firebaseUser,
          () =>
            setDoc(doc(db, 'parentLinks', linkId), {
              parentId: uid,
              studentId: config.childStudentId,
              linkCode: config.childLinkCode!.toUpperCase(),
              createdAt: serverTimestamp(),
            }),
          OperationType.CREATE,
          linkPath
        );
      } catch (error) {
        console.warn('Skipping cloud parentLink write for unverified/demo link code:', error);
      }
    }

    return mapFirestoreUserDoc(uid, userPayload);
  }

  if (config.role === 'teacher') {
    if (config.schoolCode) {
      userPayload.schoolCode = config.schoolCode.toUpperCase();
    }
    userPayload.assignedClasses = config.assignedClasses ?? ['4A'];
    await executeVerifiedFirestoreWrite(
      firebaseUser,
      () => setDoc(doc(db, 'users', uid), userPayload),
      OperationType.CREATE,
      `users/${uid}`
    );
    return mapFirestoreUserDoc(uid, userPayload);
  }

  // Admin role
  if (config.schoolCode) {
    userPayload.schoolCode = config.schoolCode.toUpperCase();
  }
  userPayload.assignedClasses = config.assignedClasses ?? ['1A', '2B', '3A', '4A', '5A', '6A'];
  await executeVerifiedFirestoreWrite(
    firebaseUser,
    async () => {
      const batch = writeBatch(db);
      batch.set(doc(db, 'users', uid), userPayload);
      if (email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
        batch.set(doc(db, 'admins', uid), {
          uid,
          email,
          createdAt: serverTimestamp(),
        });
      }
      await batch.commit();
    },
    OperationType.CREATE,
    `users/${uid}`
  );
  return mapFirestoreUserDoc(uid, userPayload);
}

/**
 * Memuat profil pengguna dari Firestore, atau membuat profil awal untuk akun Google baru / akun email terverifikasi.
 */
async function loadOrInitializeUserAccount(
  firebaseUser: User,
  googleIntent?: GoogleRegisterIntent
): Promise<UserAccountInfo> {
  const uid = firebaseUser.uid;
  const existingLoad = inFlightAccountLoads.get(uid);
  if (existingLoad && !googleIntent) {
    return existingLoad;
  }

  const run = async (): Promise<UserAccountInfo> => {
  const userDocPath = `users/${uid}`;

  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (snap.exists()) {
      clearPendingRegistration(uid, firebaseUser.email);
      void deletePendingRegistrationFromCloud(uid);
      return mapFirestoreUserDoc(uid, snap.data() as Record<string, unknown>);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userDocPath);
  }

  const pending =
    getPendingRegistration(uid, firebaseUser.email) ??
    (await fetchPendingRegistrationFromCloud(uid));

  if (pending && firebaseUser.emailVerified) {
    const persisted = await persistNewUserProfileToFirestore(firebaseUser, pending);
    clearPendingRegistration(uid, firebaseUser.email);
    await deletePendingRegistrationFromCloud(uid);
    return persisted;
  }

  if (!firebaseUser.emailVerified) {
    const fallbackName =
      pending?.fullName ?? firebaseUser.displayName ?? firebaseUser.email?.split('@')[0] ?? 'Pengguna';
    return {
      id: uid,
      name: fallbackName,
      email: firebaseUser.email ?? '',
      role: pending?.role ?? 'student',
      username: pending?.username,
      birthDate: pending?.birthDate,
      grade: pending?.grade ?? 4,
      classCode: pending?.classCode ?? '4A',
      linkCode: pending?.linkCode,
      linkedStudentIds: pending?.childStudentId ? [pending.childStudentId] : undefined,
      assignedClasses: pending?.assignedClasses,
      school: pending?.schoolName ?? DEMO_STAGE_INFO.schoolName,
      avatarId: pending?.avatarId ?? 'explorer',
      motto: pending?.motto ?? 'Verifikasi emailmu untuk menyimpan progres ke Cloud Firestore.',
    };
  }

  const isBootstrapped =
    firebaseUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

  if (googleIntent) {
    if (googleIntent.role === 'parent') {
      const resolved = googleIntent.childLinkCode
        ? await resolveChildByLinkCode(googleIntent.childLinkCode)
        : null;
      return persistNewUserProfileToFirestore(firebaseUser, {
        role: 'parent',
        fullName: googleIntent.fullName || firebaseUser.displayName || 'Orang Tua',
        avatarId: 'scholar',
        schoolName: DEMO_STAGE_INFO.schoolName,
        motto: resolved
          ? `Mendampingi ${resolved.child.name} belajar setiap hari.`
          : 'Mendampingi tumbuh kembang belajar ananda.',
        childLinkCode: resolved?.child.linkCode,
        childStudentId: resolved?.child.id,
      });
    }

    if (googleIntent.role === 'teacher-admin') {
      const invite = googleIntent.schoolInviteCode
        ? await resolveSchoolInviteCode(googleIntent.schoolInviteCode)
        : null;

      if (invite && invite.fromFirestore) {
        return persistNewUserProfileToFirestore(firebaseUser, {
          role: invite.role,
          fullName: googleIntent.fullName || firebaseUser.displayName || 'Pendidik',
          avatarId: 'robot',
          schoolCode: invite.code,
          assignedClasses: invite.assignedClasses,
          schoolName: invite.schoolName,
          motto: invite.label,
        });
      }

      if (isBootstrapped) {
        return persistNewUserProfileToFirestore(firebaseUser, {
          role: 'admin',
          fullName: googleIntent.fullName || firebaseUser.displayName || 'Admin Sekolah',
          avatarId: 'robot',
          assignedClasses: ['1A', '2B', '3A', '4A', '5A', '6A'],
          schoolName: DEMO_STAGE_INFO.schoolName,
          motto: 'Admin Sekolah Smart Kids Academy',
        });
      }
    }

    const grade = googleIntent.grade ?? 4;
    return persistNewUserProfileToFirestore(firebaseUser, {
      role: 'student',
      fullName: googleIntent.fullName || firebaseUser.displayName || 'Penjelajah Cilik',
      username: googleIntent.username,
      birthDate: googleIntent.birthDate,
      grade,
      classCode: `${grade}A`,
      avatarId: googleIntent.avatarId ?? 'explorer',
      schoolName: DEMO_STAGE_INFO.schoolName,
      motto: `Siap berpetualang belajar di Kelas ${grade} SD!`,
    });
  }

  if (isBootstrapped) {
    return persistNewUserProfileToFirestore(firebaseUser, {
      role: 'admin',
      fullName: firebaseUser.displayName || 'Admin Smart Kids Academy',
      avatarId: 'robot',
      assignedClasses: ['1A', '2B', '3A', '4A', '5A', '6A'],
      schoolName: DEMO_STAGE_INFO.schoolName,
      motto: 'Administrator Utama Smart Kids Academy',
    });
  }

  return persistNewUserProfileToFirestore(firebaseUser, {
    role: 'student',
    fullName: firebaseUser.displayName || 'Penjelajah Cilik',
    grade: 4,
    classCode: '4A',
    avatarId: 'explorer',
    schoolName: DEMO_STAGE_INFO.schoolName,
    motto: 'Siap menaklukkan pulau belajar setiap hari!',
  });
  };

  const promise = run().finally(() => {
    if (inFlightAccountLoads.get(uid) === promise) {
      inFlightAccountLoads.delete(uid);
    }
  });
  inFlightAccountLoads.set(uid, promise);
  return promise;
}

export const authService = {
  isEmailVerified(): boolean {
    return Boolean(auth.currentUser?.emailVerified);
  },

  /**
   * Mendengarkan perubahan sesi Firebase Auth secara real-time.
   * Login tetap aktif secara otomatis saat aplikasi dibuka kembali selama session masih valid.
   */
  subscribeAuthChanges(handlers: {
    onAuthResolved: (user: UserAccountInfo | null, emailVerified: boolean) => void;
  }): () => void {
    let lastUid: string | null = null;
    return onAuthStateChanged(auth, async (firebaseUser) => {
      const nextUid = firebaseUser?.uid ?? null;
      if (lastUid && nextUid !== lastUid) {
        activeFirestoreListeners.teardownAll();
      }
      lastUid = nextUid;

      if (!firebaseUser) {
        activeFirestoreListeners.teardownAll();
        handlers.onAuthResolved(null, false);
        return;
      }
      if (activeAuthFlowCount > 0) {
        // Biarkan alur masuk/pendaftaran/verifikasi aktif menyelesaikan token & profil tanpa race condition
        return;
      }
      try {
        await ensureVerifiedAuthToken(firebaseUser);
        const account = await loadOrInitializeUserAccount(firebaseUser);
        handlers.onAuthResolved(account, firebaseUser.emailVerified);
      } catch (err) {
        console.error('Gagal memuat profil pengguna Firebase:', err);
        handlers.onAuthResolved(null, false);
      }
    });
  },

  /**
   * Masuk cepat dengan akun Google melalui Firebase Auth Popup (signInWithPopup).
   */
  async signInWithGoogle(intent?: GoogleRegisterIntent): Promise<AuthOperationResult> {
    return runWithAuthFlowLock(async () => {
      try {
        if (intent?.role === 'teacher-admin' && intent.schoolInviteCode) {
          const preCheck = await resolveSchoolInviteCode(intent.schoolInviteCode);
          if (!preCheck) {
            return {
              ok: false,
              message:
                'Kode sekolah atau undangan administrator tidak valid. Minta Admin mengaktifkan kode undangan di Dashboard Admin (contoh: GURU-SDN-4A, GURU-SDN-2B, ADMIN-SKA-2026).',
            };
          }
        }

        activeFirestoreListeners.teardownAll();
        const cred = await signInWithPopup(auth, googleProvider);
        await ensureVerifiedAuthToken(cred.user);
        const account = await loadOrInitializeUserAccount(cred.user, intent);
        return { ok: true, user: account };
      } catch (error) {
        return { ok: false, message: translateAuthError(getFirebaseErrorCode(error)) };
      }
    });
  },

  /**
   * Login menggunakan Email dan Kata Sandi melalui Firebase Auth.
   */
  async signInWithEmailPassword(email: string, password: string): Promise<AuthOperationResult> {
    return runWithAuthFlowLock(async () => {
      try {
        activeFirestoreListeners.teardownAll();
        const cred = await signInWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
        await ensureVerifiedAuthToken(cred.user);
        const account = await loadOrInitializeUserAccount(cred.user);
        return { ok: true, user: account };
      } catch (error) {
        return { ok: false, message: translateAuthError(getFirebaseErrorCode(error)) };
      }
    });
  },

  /**
   * Registrasi SISWA via Firebase Auth (tanpa menyimpan password di Firestore).
   */
  async registerStudent(input: StudentRegisterInput): Promise<AuthOperationResult> {
    const normalizedEmail = input.email.trim().toLowerCase();
    const cleanUsername = sanitizeUsername(input.username.trim().toLowerCase(), String(Date.now()));
    const linkCode = generateStudentLinkCode(cleanUsername, input.grade);
    const classCode = `${input.grade}A`;

    const studentPending: PendingEmailProfile = {
      role: 'student',
      fullName: clampString(input.fullName, 80),
      username: cleanUsername,
      birthDate: input.birthDate,
      grade: input.grade,
      classCode,
      avatarId: input.avatarId,
      linkCode,
      schoolName: DEMO_STAGE_INFO.schoolName,
      motto: `Siap berpetualang belajar di Kelas ${input.grade} SD!`,
    };

    return runWithAuthFlowLock(async () => {
      try {
        activeFirestoreListeners.teardownAll();
        preRegisterPendingByEmail(normalizedEmail, studentPending);
        const cred = await createUserWithEmailAndPassword(auth, normalizedEmail, input.password);
        await updateProfile(cred.user, { displayName: clampString(input.fullName, 80) });
        savePendingRegistration(cred.user.uid, studentPending, normalizedEmail);
        await savePendingRegistrationToCloud(cred.user.uid, studentPending);

        try {
          await sendEmailVerification(cred.user);
        } catch {
          // Abaikan jika rate limit email verifikasi
        }

        const account = await loadOrInitializeUserAccount(cred.user);
        return {
          ok: true,
          user: account,
          needsEmailConfirmation: !cred.user.emailVerified,
          message: !cred.user.emailVerified
            ? `Akun siswa berhasil dibuat! Kami telah mengirim tautan verifikasi ke ${normalizedEmail}. Klik tautan di email lalu tekan "Saya Sudah Verifikasi" untuk masuk ke halaman akun.`
            : undefined,
        };
      } catch (error) {
        pendingByEmail.delete(normalizedEmail);
        return { ok: false, message: translateAuthError(getFirebaseErrorCode(error)) };
      }
    });
  },

  /**
   * Registrasi ORANG TUA via Firebase Auth (kode penghubung anak opsional; dapat dihubungkan nanti melalui Profil Anak).
   */
  async registerParent(
    input: ParentRegisterInput,
    availableChildren: ParentChildSummary[]
  ): Promise<AuthOperationResult> {
    const normalizedEmail = input.email.trim().toLowerCase();
    const rawCode = (input.childLinkCode ?? '').trim();
    const resolved = rawCode
      ? await resolveChildByLinkCode(rawCode, availableChildren)
      : null;
    if (rawCode && !resolved) {
      return {
        ok: false,
        message:
          'Kode penghubung anak tidak ditemukan. Periksa kembali kode siswa dari halaman Profil Anak (contoh: SKA-BIMA-04).',
      };
    }

    const defaultMotto = resolved
      ? `Mendampingi ${resolved.child.name} belajar setiap hari.`
      : 'Mendampingi anak belajar di Smart Kids Academy.';

    const parentPending: PendingEmailProfile = {
      role: 'parent',
      fullName: clampString(input.fullName, 80),
      avatarId: 'scholar',
      schoolName: DEMO_STAGE_INFO.schoolName,
      motto: clampString(defaultMotto, 160),
      childLinkCode: resolved?.child.linkCode,
      childStudentId: resolved?.child.id,
    };

    return runWithAuthFlowLock(async () => {
      try {
        activeFirestoreListeners.teardownAll();
        preRegisterPendingByEmail(normalizedEmail, parentPending);
        const cred = await createUserWithEmailAndPassword(auth, normalizedEmail, input.password);
        await updateProfile(cred.user, { displayName: clampString(input.fullName, 80) });
        savePendingRegistration(cred.user.uid, parentPending, normalizedEmail);
        await savePendingRegistrationToCloud(cred.user.uid, parentPending);

        try {
          await sendEmailVerification(cred.user);
        } catch {
          // Abaikan jika rate limit email verifikasi
        }

        const account = await loadOrInitializeUserAccount(cred.user);
        return {
          ok: true,
          user: account,
          needsEmailConfirmation: !cred.user.emailVerified,
          message: !cred.user.emailVerified
            ? `Akun Orang Tua berhasil dibuat! Kami telah mengirim tautan verifikasi ke ${normalizedEmail}. Klik tautan di email lalu tekan "Saya Sudah Verifikasi" untuk masuk.`
            : undefined,
        };
      } catch (error) {
        pendingByEmail.delete(normalizedEmail);
        return { ok: false, message: translateAuthError(getFirebaseErrorCode(error)) };
      }
    });
  },

  /**
   * Registrasi GURU / ADMIN via Firebase Auth + validasi kode sekolah / undangan administrator.
   */
  async registerTeacherOrAdmin(input: TeacherRegisterInput): Promise<AuthOperationResult> {
    const normalizedEmail = input.email.trim().toLowerCase();
    const invite = await resolveSchoolInviteCode(input.schoolInviteCode);

    if (!invite) {
      return {
        ok: false,
        message:
          'Kode sekolah atau undangan administrator tidak valid. Contoh kode sekolah: GURU-SDN-4A, GURU-SDN-2B, atau ADMIN-SKA-2026.',
      };
    }

    const teacherPending: PendingEmailProfile = {
      role: invite.role,
      fullName: clampString(input.fullName, 80),
      avatarId: 'robot',
      schoolCode: invite.code,
      assignedClasses: invite.assignedClasses,
      schoolName: invite.schoolName,
      motto: invite.label,
    };

    return runWithAuthFlowLock(async () => {
      try {
        preRegisterPendingByEmail(normalizedEmail, teacherPending);
        const cred = await createUserWithEmailAndPassword(auth, normalizedEmail, input.password);
        await updateProfile(cred.user, { displayName: clampString(input.fullName, 80) });
        savePendingRegistration(cred.user.uid, teacherPending, normalizedEmail);
        await savePendingRegistrationToCloud(cred.user.uid, teacherPending);

        try {
          await sendEmailVerification(cred.user);
        } catch {
          // Abaikan jika rate limit email verifikasi
        }

        const account = await loadOrInitializeUserAccount(cred.user);
        return {
          ok: true,
          user: account,
          needsEmailConfirmation: !cred.user.emailVerified,
          message: !cred.user.emailVerified
            ? `Akun ${invite.role === 'admin' ? 'Admin' : 'Guru'} berhasil dibuat! Kami telah mengirim tautan verifikasi ke ${normalizedEmail}. Klik tautan di email lalu tekan "Saya Sudah Verifikasi" untuk masuk.`
            : undefined,
        };
      } catch (error) {
        pendingByEmail.delete(normalizedEmail);
        return { ok: false, message: translateAuthError(getFirebaseErrorCode(error)) };
      }
    });
  },

  /**
   * Mengirim email reset kata sandi melalui Firebase Auth.
   */
  async sendPasswordReset(email: string): Promise<AuthOperationResult> {
    const normalizedEmail = email.trim().toLowerCase();
    try {
      await sendPasswordResetEmail(auth, normalizedEmail);
      return {
        ok: true,
        message: `Jika email ${normalizedEmail} terdaftar, tautan atur ulang kata sandi telah dikirim ke kotak masukmu.`,
      };
    } catch (error) {
      return { ok: false, message: translateAuthError(getFirebaseErrorCode(error)) };
    }
  },

  /**
   * Memuat ulang status verifikasi email Firebase Auth dan menyinkronkan profil ke Firestore.
   */
  async refreshVerificationStatus(): Promise<{ verified: boolean; user?: UserAccountInfo }> {
    return runWithAuthFlowLock(async () => {
      const current = auth.currentUser;
      if (!current) return { verified: false };
      await reload(current);
      if (!current.emailVerified) return { verified: false };
      await current.getIdToken(true);
      await waitMs(200);
      const account = await loadOrInitializeUserAccount(current);
      return { verified: true, user: account };
    });
  },

  async resendVerificationEmail(): Promise<{ ok: boolean; message: string }> {
    const current = auth.currentUser;
    if (!current) return { ok: false, message: 'Tidak ada sesi aktif.' };
    try {
      await sendEmailVerification(current);
      return { ok: true, message: `Email verifikasi telah dikirim ulang ke ${current.email}.` };
    } catch (error) {
      return { ok: false, message: translateAuthError(getFirebaseErrorCode(error)) };
    }
  },

  /**
   * Memperbarui profil akun di Cloud Firestore secara atomik (langsung tersinkron ke perangkat lain).
   */
  async updateUserProfile(
    account: UserAccountInfo,
    updates: { name: string; motto: string; avatarId: AvatarId; grade?: number }
  ): Promise<void> {
    const current = auth.currentUser;
    if (!current || !current.emailVerified) return;

    const uid = current.uid;
    const fullName = clampString(updates.name, 80);
    const motto = clampString(updates.motto, 160);
    const path = `users/${uid}`;

    try {
      if (account.role === 'student') {
        const nextGrade = updates.grade ?? account.grade ?? 4;
        const nextClass = `${nextGrade}A`;
        const batch = writeBatch(db);
        batch.update(doc(db, 'users', uid), {
          fullName,
          motto,
          avatarId: updates.avatarId,
          grade: nextGrade,
          classCode: nextClass,
          updatedAt: serverTimestamp(),
        });
        if (account.linkCode) {
          batch.update(doc(db, 'studentLinkCodes', account.linkCode), {
            studentName: fullName,
            grade: nextGrade,
            classCode: nextClass,
            avatarId: updates.avatarId,
          });
        }
        batch.update(doc(db, 'studentProgress', uid), {
          studentName: fullName,
          grade: nextGrade,
          classCode: nextClass,
          avatarId: updates.avatarId,
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
      } else {
        await updateDoc(doc(db, 'users', uid), {
          fullName,
          motto,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  },

  /**
   * Mengakhiri sesi autentikasi Firebase dengan aman.
   */
  async signOut(): Promise<void> {
    activeFirestoreListeners.teardownAll();
    await firebaseSignOut(auth);
  },
};

/**
 * Layanan sinkronisasi permanen & real-time antar-perangkat di Cloud Firestore.
 */
export const firestoreDataService = {
  teardownAllListeners(): void {
    activeFirestoreListeners.teardownAll();
  },

  /**
   * Sinkronisasi profil akun real-time lintas perangkat (/users/{uid}).
   */
  subscribeUserProfile(
    uid: string,
    onUpdate: (account: UserAccountInfo) => void
  ): Unsubscribe {
    const path = `users/${uid}`;
    let disposed = false;
    const rawUnsub = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (!disposed && snap.exists()) {
          onUpdate(mapFirestoreUserDoc(uid, snap.data() as Record<string, unknown>));
        }
      },
      (error) => {
        reportSnapshotError(uid, () => disposed, error, OperationType.GET, path);
      }
    );
    return activeFirestoreListeners.register(() => {
      disposed = true;
      rawUnsub();
    });
  },

  /**
   * Sinkronisasi preferensi aplikasi lintas perangkat (/userPreferences/{uid}).
   */
  subscribeUserPreferences(
    uid: string,
    onUpdate: (prefs: UserPreferences) => void
  ): Unsubscribe {
    const path = `userPreferences/${uid}`;
    let disposed = false;
    const rawUnsub = onSnapshot(
      doc(db, 'userPreferences', uid),
      (snap) => {
        if (disposed || !snap.exists()) return;
        const d = snap.data();
        onUpdate({
          soundEnabled: typeof d.soundEnabled === 'boolean' ? d.soundEnabled : true,
          reducedMotion: typeof d.reducedMotion === 'boolean' ? d.reducedMotion : false,
          largeText: typeof d.largeText === 'boolean' ? d.largeText : false,
          dailyReminder: typeof d.dailyReminder === 'boolean' ? d.dailyReminder : true,
          parentWeeklyDigest: typeof d.parentWeeklyDigest === 'boolean' ? d.parentWeeklyDigest : true,
        });
      },
      (error) => {
        reportSnapshotError(uid, () => disposed, error, OperationType.GET, path);
      }
    );
    return activeFirestoreListeners.register(() => {
      disposed = true;
      rawUnsub();
    });
  },

  async saveUserPreferences(uid: string, prefs: UserPreferences): Promise<void> {
    const current = auth.currentUser;
    if (!current || !current.emailVerified || current.uid !== uid) return;
    const path = `userPreferences/${uid}`;
    try {
      await setDoc(doc(db, 'userPreferences', uid), {
        uid,
        soundEnabled: Boolean(prefs.soundEnabled),
        reducedMotion: Boolean(prefs.reducedMotion),
        largeText: Boolean(prefs.largeText),
        dailyReminder: Boolean(prefs.dailyReminder),
        parentWeeklyDigest: Boolean(prefs.parentWeeklyDigest),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  /**
   * Sinkronisasi progres belajar siswa penuh lintas perangkat (/studentProgress/{studentId}).
   */
  subscribeStudentProgress(
    studentId: string,
    onUpdate: (progress: CloudStudentProgressPayload | null) => void
  ): Unsubscribe {
    const path = `studentProgress/${studentId}`;
    const expectedUid = auth.currentUser?.uid ?? studentId;
    const freshSubjects = createFreshStudentSubjects(INITIAL_SUBJECTS);
    const freshMissions = createFreshStudentMissions(INITIAL_MISSIONS);
    const freshWeekly = createFreshWeeklyStudy();
    let disposed = false;

    const rawUnsub = onSnapshot(
      doc(db, 'studentProgress', studentId),
      (snap) => {
        if (disposed) return;
        if (!snap.exists()) {
          onUpdate(null);
          return;
        }
        const d = snap.data() as Record<string, unknown>;
        const grade = typeof d.grade === 'number' ? d.grade : 4;
        const classCode = typeof d.classCode === 'string' ? d.classCode : `${grade}A`;
        const avatarId: AvatarId =
          d.avatarId === 'explorer' || d.avatarId === 'scholar' || d.avatarId === 'robot'
            ? d.avatarId
            : 'explorer';
        onUpdate({
          totalXp: typeof d.totalXp === 'number' ? d.totalXp : 0,
          totalStars: typeof d.totalStars === 'number' ? d.totalStars : 0,
          streakDays: typeof d.streakDays === 'number' ? d.streakDays : 0,
          dailyLimitMinutes: typeof d.dailyLimitMinutes === 'number' ? d.dailyLimitMinutes : 45,
          grade,
          classCode,
          avatarId,
          studentName: typeof d.studentName === 'string' ? d.studentName : 'Siswa Smart Kids',
          linkCode: typeof d.linkCode === 'string' ? d.linkCode : '',
          subjects: hydrateSubjectsFromCloud(freshSubjects, d.subjectStates),
          missions: hydrateMissionsFromCloud(freshMissions, d.missionStates),
          weeklyStudy: hydrateWeeklyStudyFromCloud(freshWeekly, d.weeklyStudy),
        });
      },
      (error) => {
        reportSnapshotError(expectedUid, () => disposed, error, OperationType.GET, path);
      }
    );

    return activeFirestoreListeners.register(() => {
      disposed = true;
      rawUnsub();
    });
  },

  /**
   * Sinkronisasi riwayat aktivitas belajar siswa lintas perangkat (/studentProgress/{studentId}/activities).
   */
  subscribeStudentActivities(
    studentId: string,
    onUpdate: (activities: RecentActivity[]) => void
  ): Unsubscribe {
    const path = `studentProgress/${studentId}/activities`;
    const expectedUid = auth.currentUser?.uid ?? studentId;
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(20));
    let disposed = false;

    const rawUnsub = onSnapshot(
      q,
      (snap) => {
        if (disposed) return;
        const list = snap.docs.map((d) =>
          mapFirestoreActivityDoc(d.id, d.data() as Record<string, unknown>)
        );
        onUpdate(list);
      },
      (error) => {
        reportSnapshotError(expectedUid, () => disposed, error, OperationType.LIST, path);
      }
    );

    return activeFirestoreListeners.register(() => {
      disposed = true;
      rawUnsub();
    });
  },

  /**
   * Menyimpan seluruh progres belajar siswa (XP, bintang, per-mapel, bab, misi, belajar mingguan)
   * + mencatat aktivitas baru secara atomik di Cloud Firestore.
   */
  async syncStudentProgressFull(params: {
    student: StudentProfileData;
    subjects: SubjectData[];
    missions: LearningMission[];
    clearActivities?: boolean;
    newActivity?: {
      title: string;
      subjectId: string;
      subjectName: string;
      activityType: 'Kuis' | 'Materi' | 'Misi' | 'Game';
      scoreLabel: string;
      starsEarned: number;
      chapterId?: string;
    };
  }): Promise<void> {
    const current = auth.currentUser;
    if (!current || !current.emailVerified) return;
    const uid = current.uid;
    const progressPath = `studentProgress/${uid}`;

    const academicAverage = calculateAssessedAcademicSummary(params.subjects).average;
    const masteryPercent = calculateOverallMastery(params.subjects);
    const completedMissions = params.missions.filter((m) => m.claimed).length;
    const summaryText = params.newActivity
      ? clampString(`${params.newActivity.title} · ${params.newActivity.scoreLabel}`, 160)
      : params.clearActivities
        ? ''
        : undefined;

    try {
      const ref = doc(db, 'studentProgress', uid);
      const snap = await getDoc(ref);
      const batch = writeBatch(db);

      if (!snap.exists()) {
        const classCode = `${params.student.grade}A`;
        batch.set(ref, {
          studentId: uid,
          studentName: clampString(params.student.name, 80),
          linkCode: params.student.linkCode || generateStudentLinkCode(params.student.username, params.student.grade),
          grade: params.student.grade,
          classCode,
          avatarId: params.student.avatarId,
          totalXp: Math.max(0, Math.min(1000000, Math.round(params.student.totalXp))),
          totalStars: Math.max(0, Math.min(50000, Math.round(params.student.totalStars))),
          academicAverage: Math.max(0, Math.min(100, Math.round(academicAverage))),
          masteryPercent: Math.max(0, Math.min(100, Math.round(masteryPercent))),
          completedMissions: Math.max(0, Math.round(completedMissions)),
          dailyLimitMinutes: 45,
          streakDays: Math.max(0, Math.min(3650, Math.round(params.student.streakDays))),
          subjectStates: serializeSubjectsToCloud(params.subjects),
          missionStates: serializeMissionsToCloud(params.missions),
          weeklyStudy: serializeWeeklyStudyToCloud(params.student.weeklyStudy),
          lastActivitySummary: summaryText ?? '',
          updatedAt: serverTimestamp(),
        });
      } else {
        const updatePayload: Record<string, unknown> = {
          totalXp: Math.max(0, Math.min(1000000, Math.round(params.student.totalXp))),
          totalStars: Math.max(0, Math.min(50000, Math.round(params.student.totalStars))),
          academicAverage: Math.max(0, Math.min(100, Math.round(academicAverage))),
          masteryPercent: Math.max(0, Math.min(100, Math.round(masteryPercent))),
          completedMissions: Math.max(0, Math.round(completedMissions)),
          streakDays: Math.max(0, Math.min(3650, Math.round(params.student.streakDays))),
          subjectStates: serializeSubjectsToCloud(params.subjects),
          missionStates: serializeMissionsToCloud(params.missions),
          weeklyStudy: serializeWeeklyStudyToCloud(params.student.weeklyStudy),
          updatedAt: serverTimestamp(),
        };
        if (summaryText !== undefined) {
          updatePayload.lastActivitySummary = summaryText;
        }
        batch.update(ref, updatePayload);
      }

      if (params.clearActivities) {
        const actSnap = await getDocs(
          query(collection(db, `studentProgress/${uid}/activities`), limit(25))
        );
        for (const d of actSnap.docs) {
          batch.delete(d.ref);
        }
      }

      if (params.newActivity) {
        const activityId = `act_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const actPayload: Record<string, unknown> = {
          studentId: uid,
          title: clampString(params.newActivity.title, 120),
          subjectId: params.newActivity.subjectId.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 32) || 'matematika',
          subjectName: clampString(params.newActivity.subjectName, 60),
          activityType: params.newActivity.activityType,
          scoreLabel: clampString(params.newActivity.scoreLabel, 40),
          starsEarned: Math.max(0, Math.min(10, Math.round(params.newActivity.starsEarned))),
          createdAt: serverTimestamp(),
        };
        if (params.newActivity.chapterId) {
          actPayload.chapterId = params.newActivity.chapterId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
        }
        batch.set(doc(db, 'studentProgress', uid, 'activities', activityId), actPayload);
      }

      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, progressPath);
    }
  },

  /**
   * Sinkronisasi real-time anak-anak terhubung bagi Orang Tua (parentLinks + masing-masing studentProgress).
   */
  subscribeParentLinkedChildren(
    parentUid: string,
    onUpdate: (children: ParentChildSummary[]) => void,
    onConfirmedChildIds?: (childIds: string[]) => void
  ): Unsubscribe {
    const linksPath = 'parentLinks';
    const linksQuery = query(collection(db, linksPath), where('parentId', '==', parentUid), limit(10));
    const childUnsubs = new Map<string, Unsubscribe>();
    const childDataMap = new Map<string, ParentChildSummary>();
    const retriedChildIds = new Set<string>();
    const activeIds = new Set<string>();
    let disposed = false;

    const emitChildren = () => {
      if (disposed) return;
      onUpdate(Array.from(childDataMap.values()));
    };

    const emitConfirmedIds = () => {
      if (disposed || !onConfirmedChildIds) return;
      onConfirmedChildIds(buildVerifiedParentChildIds(Array.from(activeIds)));
    };

    const attachChildProgressListener = (studentId: string) => {
      const childPath = `studentProgress/${studentId}`;
      const childUnsub = onSnapshot(
        doc(db, 'studentProgress', studentId),
        (progSnap) => {
          if (disposed || !activeIds.has(studentId)) return;
          if (progSnap.exists()) {
            childDataMap.set(
              studentId,
              buildParentChildSummaryFromCloud(
                studentId,
                progSnap.data() as Record<string, unknown>,
                INITIAL_SUBJECTS,
                DEMO_STAGE_INFO.schoolName
              )
            );
            emitChildren();
          }
        },
        (err) => {
          if (
            shouldIgnoreStaleListenerError({
              expectedUid: parentUid,
              currentUid: auth.currentUser?.uid,
              isDisposed: disposed || !activeIds.has(studentId),
            })
          ) {
            return;
          }

          if (isFirestorePermissionDenied(err) && !retriedChildIds.has(studentId)) {
            retriedChildIds.add(studentId);
            const prevUnsub = childUnsubs.get(studentId);
            if (prevUnsub) {
              prevUnsub();
              childUnsubs.delete(studentId);
            }
            const linkRef = doc(db, 'parentLinks', `${parentUid}_${studentId}`);
            void waitMs(350)
              .then(() => getDocFromServer(linkRef))
              .then((linkSnap) => {
                if (disposed || !activeIds.has(studentId) || auth.currentUser?.uid !== parentUid) {
                  return;
                }
                if (linkSnap.exists()) {
                  attachChildProgressListener(studentId);
                } else {
                  activeIds.delete(studentId);
                  childDataMap.delete(studentId);
                  emitChildren();
                  emitConfirmedIds();
                }
              })
              .catch(() => {
                reportSnapshotError(
                  parentUid,
                  () => disposed || !activeIds.has(studentId),
                  err,
                  OperationType.GET,
                  childPath
                );
              });
            return;
          }

          reportSnapshotError(
            parentUid,
            () => disposed || !activeIds.has(studentId),
            err,
            OperationType.GET,
            childPath
          );
        }
      );
      childUnsubs.set(studentId, childUnsub);
    };

    const unsubLinks = onSnapshot(
      linksQuery,
      (snap) => {
        if (disposed) return;
        const nextActiveIds = new Set<string>();
        for (const linkDoc of snap.docs) {
          const studentId = String(linkDoc.data().studentId ?? '');
          if (
            !isConfirmedParentLinkDoc({
              docId: linkDoc.id,
              parentUid,
              studentId,
              hasPendingWrites: linkDoc.metadata.hasPendingWrites,
            })
          ) {
            continue;
          }
          nextActiveIds.add(studentId);
        }

        activeIds.clear();
        for (const sid of nextActiveIds) {
          activeIds.add(sid);
          if (!childUnsubs.has(sid)) {
            attachChildProgressListener(sid);
          }
        }

        // Bersihkan listener anak yang sudah tidak terhubung
        for (const [sid, unsub] of childUnsubs.entries()) {
          if (!activeIds.has(sid)) {
            unsub();
            childUnsubs.delete(sid);
            childDataMap.delete(sid);
            retriedChildIds.delete(sid);
          }
        }
        emitChildren();
        emitConfirmedIds();
      },
      (error) => {
        reportSnapshotError(parentUid, () => disposed, error, OperationType.LIST, linksPath);
      }
    );

    return activeFirestoreListeners.register(() => {
      disposed = true;
      unsubLinks();
      for (const unsub of childUnsubs.values()) {
        unsub();
      }
      childUnsubs.clear();
      activeIds.clear();
    });
  },

  async linkChildByCode(
    parentUid: string,
    code: string,
    fallbackChildren: ParentChildSummary[]
  ): Promise<{
    ok: boolean;
    message: string;
    linkedChild?: ParentChildSummary;
    fromFirestore?: boolean;
  }> {
    const resolved = await resolveChildByLinkCode(code, fallbackChildren);
    if (!resolved) {
      return {
        ok: false,
        message: 'Kode penghubung anak tidak ditemukan. Periksa kembali kode dari profil siswa.',
      };
    }

    const currentUser = auth.currentUser;
    if (resolved.fromFirestore && currentUser?.emailVerified && currentUser.uid === parentUid) {
      const linkId = `${parentUid}_${resolved.child.id}`;
      const path = `parentLinks/${linkId}`;
      const linkRef = doc(db, 'parentLinks', linkId);
      try {
        const existingLink = await getDoc(linkRef);
        if (!existingLink.exists()) {
          await executeVerifiedFirestoreWrite(
            currentUser,
            () =>
              setDoc(linkRef, {
                parentId: parentUid,
                studentId: resolved.child.id,
                linkCode: resolved.child.linkCode.toUpperCase(),
                createdAt: serverTimestamp(),
              }),
            OperationType.CREATE,
            path
          );
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    }

    return {
      ok: true,
      message: `${resolved.child.name} (Kelas ${resolved.child.grade} SD) berhasil dihubungkan secara permanen!`,
      linkedChild: resolved.child,
      fromFirestore: resolved.fromFirestore,
    };
  },

  async updateChildDailyLimit(studentId: string, minutes: number): Promise<void> {
    if (!auth.currentUser?.emailVerified) return;
    const bounded = Math.max(20, Math.min(90, Math.round(minutes)));
    const path = `studentProgress/${studentId}`;
    try {
      const ref = doc(db, 'studentProgress', studentId);
      const existing = await getDoc(ref);
      if (existing.exists()) {
        await updateDoc(ref, {
          dailyLimitMinutes: bounded,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  },

  /**
   * Sinkronisasi real-time daftar siswa binaan bagi Guru / Admin (murni dari Cloud Firestore).
   */
  subscribeTeacherStudents(
    role: UserRole,
    assignedClasses: string[],
    onUpdate: (students: TeacherStudentItem[]) => void
  ): Unsubscribe {
    const path = 'studentProgress';
    const q =
      role === 'admin'
        ? query(collection(db, path), limit(100))
        : assignedClasses.length > 0
          ? query(
              collection(db, path),
              where('classCode', 'in', assignedClasses.slice(0, 10)),
              limit(100)
            )
          : null;
    if (!q) {
      onUpdate([]);
      return () => {};
    }

    return onSnapshot(
      q,
      (snap) => {
        const items: TeacherStudentItem[] = snap.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          const avg = typeof data.academicAverage === 'number' ? Math.round(data.academicAverage) : 0;
          const mastery = typeof data.masteryPercent === 'number' ? Math.round(data.masteryPercent) : 0;
          const grade = typeof data.grade === 'number' ? data.grade : 4;
          const classCode = String(data.classCode ?? `${grade}A`);

          const subjectScores: Record<string, { score: number; mastery: number }> = {};
          if (data.subjectStates && typeof data.subjectStates === 'object') {
            for (const [subjId, val] of Object.entries(data.subjectStates as Record<string, unknown>)) {
              if (val && typeof val === 'object') {
                const sv = val as Record<string, unknown>;
                const sc = typeof sv.academicScore === 'number' ? Math.round(sv.academicScore) : 0;
                const ms = typeof sv.masteryPercent === 'number' ? Math.round(sv.masteryPercent) : 0;
                if (sc > 0 || ms > 0) {
                  subjectScores[subjId] = { score: sc, mastery: ms };
                }
              }
            }
          }

          const weekly = hydrateWeeklyStudyFromCloud([], data.weeklyStudy);
          const weeklyMinutes = weekly.reduce((sum, item) => sum + item.minutes, 0);

          return {
            id: d.id,
            name: String(data.studentName ?? 'Siswa'),
            classCode,
            grade,
            linkCode: typeof data.linkCode === 'string' ? data.linkCode : undefined,
            avatarId:
              data.avatarId === 'explorer' || data.avatarId === 'scholar' || data.avatarId === 'robot'
                ? data.avatarId
                : 'explorer',
            averageScore: avg,
            masteryPercent: mastery,
            completedMissions: typeof data.completedMissions === 'number' ? data.completedMissions : 0,
            streakDays: typeof data.streakDays === 'number' ? data.streakDays : 0,
            totalXp: typeof data.totalXp === 'number' ? data.totalXp : 0,
            totalStars: typeof data.totalStars === 'number' ? data.totalStars : 0,
            weeklyMinutes,
            status: avg >= 88 ? 'Unggul' : avg >= 75 ? 'Stabil' : 'Perlu Bimbingan',
            focusTopic: deriveStudentFocusTopic(data, INITIAL_SUBJECTS),
            lastActivitySummary:
              typeof data.lastActivitySummary === 'string' ? data.lastActivitySummary : undefined,
            subjectScores,
            updatedAtMs: data.updatedAt instanceof Timestamp ? data.updatedAt.toMillis() : undefined,
          };
        });
        onUpdate(items);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
  },

  /**
   * Sinkronisasi aktivitas terbaru anak-anak terhubung untuk Orang Tua.
   */
  subscribeParentChildActivities(
    childIds: string[],
    onUpdate: (map: Record<string, RecentActivity[]>) => void
  ): Unsubscribe {
    const cleanIds = Array.from(new Set(childIds.filter(Boolean))).slice(0, 10);
    if (cleanIds.length === 0) {
      onUpdate({});
      return () => {};
    }

    const activitiesMap: Record<string, RecentActivity[]> = {};
    const unsubs = cleanIds.map((studentId) => {
      const path = `studentProgress/${studentId}/activities`;
      const q = query(collection(db, 'studentProgress', studentId, 'activities'), orderBy('createdAt', 'desc'), limit(25));
      return onSnapshot(
        q,
        (snap) => {
          activitiesMap[studentId] = snap.docs.map((d) => {
            const data = d.data() as Record<string, unknown>;
            const createdMs = data.createdAt instanceof Timestamp ? data.createdAt.toMillis() : Date.now();
            return {
              id: d.id,
              title: String(data.title ?? 'Aktivitas Belajar'),
              subjectId: String(data.subjectId ?? 'matematika'),
              subjectName: String(data.subjectName ?? 'Matematika'),
              activityType: (data.activityType === 'Materi' ||
              data.activityType === 'Misi' ||
              data.activityType === 'Game'
                ? data.activityType
                : 'Kuis') as RecentActivity['activityType'],
              scoreLabel: String(data.scoreLabel ?? 'Selesai'),
              timeAgo: formatRelativeTimeId(createdMs),
              starsEarned: typeof data.starsEarned === 'number' ? data.starsEarned : 0,
              chapterId: typeof data.chapterId === 'string' ? data.chapterId : undefined,
            };
          });
          onUpdate({ ...activitiesMap });
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, path);
        }
      );
    });

    return () => {
      for (const unsub of unsubs) unsub();
    };
  },

  /**
   * Sinkronisasi real-time hasil kuis/evaluasi/ujian (`assessment_results`) khusus anak-anak terhubung bagi Orang Tua.
   */
  subscribeParentChildAssessmentResults(
    childIds: string[],
    onUpdate: (map: Record<string, AssessmentResultRecord[]>) => void
  ): Unsubscribe {
    const cleanIds = Array.from(new Set(childIds.filter(Boolean))).slice(0, 10);
    if (cleanIds.length === 0) {
      onUpdate({});
      return () => {};
    }

    const resultsMap: Record<string, AssessmentResultRecord[]> = {};
    const unsubs = cleanIds.map((studentId) => {
      const q = query(
        collection(db, 'assessment_results'),
        where('studentId', '==', studentId),
        limit(60)
      );
      return onSnapshot(
        q,
        (snap) => {
          resultsMap[studentId] = snap.docs
            .map((d) => {
              const data = d.data() as Record<string, unknown>;
              const createdMs = data.createdAt instanceof Timestamp ? data.createdAt.toMillis() : Date.now();
              const updatedMs = data.updatedAt instanceof Timestamp ? data.updatedAt.toMillis() : createdMs;
              const finalScore = typeof data.finalScore === 'number' ? data.finalScore : 0;
              const totalQuestions = typeof data.totalQuestions === 'number' ? data.totalQuestions : 1;
              const correctCount = typeof data.correctCount === 'number' ? data.correctCount : 0;
              return {
                resultId: typeof data.resultId === 'string' ? data.resultId : d.id,
                sessionId: typeof data.sessionId === 'string' ? data.sessionId : d.id,
                studentId: typeof data.studentId === 'string' ? data.studentId : studentId,
                studentName: typeof data.studentName === 'string' ? data.studentName : 'Siswa',
                classCode: typeof data.classCode === 'string' ? data.classCode : '4A',
                subjectId: typeof data.subjectId === 'string' ? data.subjectId : 'matematika',
                subjectName: typeof data.subjectName === 'string' ? data.subjectName : 'Matematika',
                grade: typeof data.grade === 'number' ? data.grade : 4,
                chapterTitle: typeof data.chapterTitle === 'string' ? data.chapterTitle : 'Evaluasi',
                subchapterTitles: Array.isArray(data.subchapterTitles)
                  ? data.subchapterTitles.filter((x): x is string => typeof x === 'string')
                  : [],
                mode: (typeof data.mode === 'string' ? data.mode : 'kuis') as AssessmentMode,
                resultPolicy: (typeof data.resultPolicy === 'string'
                  ? data.resultPolicy
                  : 'score-and-review') as ExamResultPolicy,
                totalQuestions,
                answeredCount: typeof data.answeredCount === 'number' ? data.answeredCount : 0,
                correctCount,
                incorrectCount: typeof data.incorrectCount === 'number' ? data.incorrectCount : 0,
                unansweredCount: typeof data.unansweredCount === 'number' ? data.unansweredCount : 0,
                pendingEssayCount: typeof data.pendingEssayCount === 'number' ? data.pendingEssayCount : 0,
                earnedWeight: typeof data.earnedWeight === 'number' ? data.earnedWeight : 0,
                totalWeight: typeof data.totalWeight === 'number' ? data.totalWeight : 100,
                objectiveEarnedWeight:
                  typeof data.objectiveEarnedWeight === 'number' ? data.objectiveEarnedWeight : 0,
                objectiveTotalWeight:
                  typeof data.objectiveTotalWeight === 'number' ? data.objectiveTotalWeight : 100,
                objectiveScore: typeof data.objectiveScore === 'number' ? data.objectiveScore : finalScore,
                finalScore,
                accuracyPercent:
                  typeof data.accuracyPercent === 'number'
                    ? data.accuracyPercent
                    : totalQuestions > 0
                      ? Math.round((correctCount / totalQuestions) * 100)
                      : 0,
                predicate: (typeof data.predicate === 'string'
                  ? data.predicate
                  : 'Perlu Latihan') as AssessmentResultRecord['predicate'],
                durationSeconds: typeof data.durationSeconds === 'number' ? data.durationSeconds : 0,
                subchapterScores: Array.isArray(data.subchapterScores)
                  ? (data.subchapterScores as SubchapterScoreItem[])
                  : [],
                answers:
                  data.answers && typeof data.answers === 'object'
                    ? (data.answers as Record<string, StudentAnswerValue>)
                    : {},
                essayGrades:
                  data.essayGrades && typeof data.essayGrades === 'object'
                    ? (data.essayGrades as Record<string, EssayRubricGradeEntry>)
                    : undefined,
                reviewStatus: (typeof data.reviewStatus === 'string'
                  ? data.reviewStatus
                  : 'auto_graded') as AssessmentReviewStatus,
                reviewedBy: typeof data.reviewedBy === 'string' ? data.reviewedBy : undefined,
                reviewedAtMs:
                  data.reviewedAt instanceof Timestamp ? data.reviewedAt.toMillis() : undefined,
                teacherFeedback:
                  typeof data.teacherFeedback === 'string' ? data.teacherFeedback : undefined,
                createdAtMs: createdMs,
                updatedAtMs: updatedMs,
              };
            })
            .sort((a, b) => b.createdAtMs - a.createdAtMs);
          onUpdate({ ...resultsMap });
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, `assessment_results?studentId=${studentId}`);
        }
      );
    });

    return () => {
      for (const unsub of unsubs) unsub();
    };
  },

  /**
   * TAHAP 11: Sinkronisasi real-time Jadwal Ujian (/examSchedules) sesuai kelas tanggung jawab Guru/Admin/Siswa.
   */
  subscribeExamSchedules(
    role: UserRole,
    assignedClasses: string[],
    studentClassCode: string | undefined,
    onUpdate: (schedules: ExamScheduleRecord[]) => void
  ): Unsubscribe {
    const colRef = collection(db, 'examSchedules');
    let q = null;
    if (role === 'admin') {
      q = query(colRef, limit(80));
    } else if (role === 'teacher' && assignedClasses.length > 0) {
      q = query(colRef, where('classCode', 'in', assignedClasses.slice(0, 10)), limit(80));
    } else if (role === 'student' && studentClassCode) {
      q = query(colRef, where('classCode', '==', studentClassCode), limit(30));
    }

    if (!q) {
      onUpdate([]);
      return () => {};
    }

    return onSnapshot(
      q,
      (snap) => {
        const list: ExamScheduleRecord[] = snap.docs
          .map((d) => {
            const data = d.data() as Record<string, unknown>;
            const createdMs = data.createdAt instanceof Timestamp ? data.createdAt.toMillis() : Date.now();
            const updatedMs = data.updatedAt instanceof Timestamp ? data.updatedAt.toMillis() : createdMs;
            return {
              scheduleId: typeof data.scheduleId === 'string' ? data.scheduleId : d.id,
              teacherId: typeof data.teacherId === 'string' ? data.teacherId : '',
              teacherName: typeof data.teacherName === 'string' ? data.teacherName : 'Guru',
              classCode: typeof data.classCode === 'string' ? data.classCode : '4A',
              grade: typeof data.grade === 'number' ? data.grade : 4,
              subjectId: typeof data.subjectId === 'string' ? data.subjectId : 'matematika',
              subjectName: typeof data.subjectName === 'string' ? data.subjectName : 'Matematika',
              chapterTitle: typeof data.chapterTitle === 'string' ? data.chapterTitle : 'Bab 1',
              title: typeof data.title === 'string' ? data.title : 'Ujian',
              mode: (data.mode === 'kuis' || data.mode === 'evaluasi' ? data.mode : 'ujian') as ExamScheduleRecord['mode'],
              examDate: typeof data.examDate === 'string' ? data.examDate : '2026-06-01',
              startTime: typeof data.startTime === 'string' ? data.startTime : '08:00',
              durationMinutes: typeof data.durationMinutes === 'number' ? data.durationMinutes : 45,
              status: (data.status === 'berlangsung' || data.status === 'selesai'
                ? data.status
                : 'terjadwal') as ExamScheduleStatus,
              notes: typeof data.notes === 'string' ? data.notes : '',
              createdAtMs: createdMs,
              updatedAtMs: updatedMs,
            };
          })
          .sort((a, b) => `${a.examDate} ${a.startTime}`.localeCompare(`${b.examDate} ${b.startTime}`));
        onUpdate(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'examSchedules');
      }
    );
  },

  async createExamSchedule(
    input: ExamScheduleInput & { teacherId: string; teacherName: string }
  ): Promise<{ ok: boolean; message: string; schedule?: ExamScheduleRecord }> {
    const current = auth.currentUser;
    if (!current || !current.emailVerified) {
      return { ok: false, message: 'Verifikasi email akun terlebih dahulu sebelum menyimpan jadwal ujian.' };
    }

    const cleanTitle = clampString(input.title, 140);
    const cleanChapter = clampString(input.chapterTitle, 120);
    const cleanClassCode = input.classCode.trim().toUpperCase();
    if (cleanTitle.length < 3) {
      return { ok: false, message: 'Judul ujian minimal 3 karakter.' };
    }
    if (cleanChapter.length < 2) {
      return { ok: false, message: 'Nama bab minimal 2 karakter.' };
    }
    if (!/^[1-6][A-Z]$/.test(cleanClassCode)) {
      return { ok: false, message: 'Pilih kode kelas yang valid (contoh: 4A).' };
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.examDate)) {
      return { ok: false, message: 'Tanggal ujian wajib diisi (YYYY-MM-DD).' };
    }
    if (!/^\d{2}:\d{2}$/.test(input.startTime)) {
      return { ok: false, message: 'Jam mulai ujian wajib diisi (HH:mm).' };
    }

    const scheduleId = `exam_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const safeGrade = Math.max(1, Math.min(6, Math.round(Number(cleanClassCode[0]) || input.grade || 4)));
    const safeDuration = Math.max(5, Math.min(180, Math.round(input.durationMinutes || 45)));
    const cleanTeacherName = clampString(input.teacherName || 'Guru Smart Kids', 80);
    const cleanNotes = clampString(input.notes || '', 300);
    const path = `examSchedules/${scheduleId}`;

    try {
      await setDoc(doc(db, 'examSchedules', scheduleId), {
        scheduleId,
        teacherId: current.uid,
        teacherName: cleanTeacherName.length >= 2 ? cleanTeacherName : 'Guru Smart Kids',
        classCode: cleanClassCode,
        grade: safeGrade,
        subjectId: input.subjectId,
        subjectName: clampString(input.subjectName || 'Matematika', 80),
        chapterTitle: cleanChapter,
        title: cleanTitle,
        mode: input.mode,
        examDate: input.examDate,
        startTime: input.startTime,
        durationMinutes: safeDuration,
        status: input.status || 'terjadwal',
        notes: cleanNotes,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return {
        ok: true,
        message: `Jadwal "${cleanTitle}" untuk Kelas ${cleanClassCode} berhasil disimpan ke database.`,
        schedule: {
          scheduleId,
          teacherId: current.uid,
          teacherName: cleanTeacherName,
          classCode: cleanClassCode,
          grade: safeGrade,
          subjectId: input.subjectId,
          subjectName: input.subjectName,
          chapterTitle: cleanChapter,
          title: cleanTitle,
          mode: input.mode,
          examDate: input.examDate,
          startTime: input.startTime,
          durationMinutes: safeDuration,
          status: input.status || 'terjadwal',
          notes: cleanNotes,
          createdAtMs: Date.now(),
          updatedAtMs: Date.now(),
        },
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  },

  async updateExamScheduleStatus(
    scheduleId: string,
    status: ExamScheduleStatus
  ): Promise<{ ok: boolean; message: string }> {
    const current = auth.currentUser;
    if (!current || !current.emailVerified) {
      return { ok: false, message: 'Verifikasi email akun terlebih dahulu.' };
    }
    const path = `examSchedules/${scheduleId}`;
    try {
      await updateDoc(doc(db, 'examSchedules', scheduleId), {
        status,
        updatedAt: serverTimestamp(),
      });
      return { ok: true, message: 'Status jadwal ujian berhasil diperbarui.' };
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  },

  async deleteExamSchedule(scheduleId: string): Promise<{ ok: boolean; message: string }> {
    const current = auth.currentUser;
    if (!current || !current.emailVerified) {
      return { ok: false, message: 'Verifikasi email akun terlebih dahulu.' };
    }
    const path = `examSchedules/${scheduleId}`;
    try {
      await deleteDoc(doc(db, 'examSchedules', scheduleId));
      return { ok: true, message: 'Jadwal ujian berhasil dihapus dari database.' };
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },

  /**
   * Sinkronisasi real-time misi kelas (/classMissions) untuk Guru, Admin, dan Siswa di kelas terkait.
   */
  subscribeClassMissions(
    role: UserRole,
    assignedClasses: string[],
    studentClassCode: string | undefined,
    onUpdate: (missions: ClassAnnouncement[]) => void
  ): Unsubscribe {
    const path = 'classMissions';
    const q =
      role === 'admin'
        ? query(collection(db, path), limit(30))
        : role === 'teacher' && assignedClasses.length > 0
          ? query(
              collection(db, path),
              where('classCode', 'in', assignedClasses.slice(0, 10)),
              limit(30)
            )
          : role === 'student' && studentClassCode
            ? query(collection(db, path), where('classCode', '==', studentClassCode), limit(20))
            : null;
    if (!q) return () => {};

    return subscribeManagedQuery(q, path, (snap) => {
      const list: ClassAnnouncement[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          title: String(data.title ?? ''),
          classCode: String(data.classCode ?? '4A'),
          subjectName: String(data.subjectName ?? 'Matematika'),
          dueLabel: String(data.dueLabel ?? 'Minggu ini'),
          completedCount: typeof data.completedCount === 'number' ? data.completedCount : 0,
          totalStudents: typeof data.totalStudents === 'number' ? data.totalStudents : 24,
        };
      });
      onUpdate(list);
    });
  },

  async createClassMission(input: {
    teacherId: string;
    classCode: string;
    title: string;
    subjectName: string;
    dueLabel: string;
    totalStudents: number;
  }): Promise<ClassAnnouncement | null> {
    if (!auth.currentUser?.emailVerified) return null;
    const missionId = `m_${Date.now()}`;
    const path = `classMissions/${missionId}`;
    const payload = {
      teacherId: input.teacherId,
      classCode: input.classCode.trim().toUpperCase().slice(0, 12),
      title: clampString(input.title, 120),
      subjectName: clampString(input.subjectName, 60),
      dueLabel: clampString(input.dueLabel, 60),
      completedCount: 0,
      totalStudents: Math.max(1, Math.min(500, Math.round(input.totalStudents))),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'classMissions', missionId), payload);
      return {
        id: missionId,
        title: payload.title,
        classCode: payload.classCode,
        subjectName: payload.subjectName,
        dueLabel: payload.dueLabel,
        completedCount: 0,
        totalStudents: payload.totalStudents,
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  },

  /**
   * Sinkronisasi real-time kurikulum Kelas 1-6 SD (/curriculumGrades).
   */
  subscribeCurriculumGrades(
    role: UserRole,
    onUpdate: (grades: AdminGradeCurriculum[]) => void
  ): Unsubscribe {
    const path = 'curriculumGrades';
    const q =
      role === 'admin'
        ? query(collection(db, path), limit(10))
        : query(collection(db, path), where('published', '==', true), limit(10));

    return onSnapshot(
      q,
      (snap) => {
        if (snap.empty) return;
        const grades = snap.docs
          .map((d) => {
            const data = d.data();
            return {
              grade: Number(data.grade ?? 1),
              activeStudents: Number(data.activeStudents ?? 50),
              subjectsCount: Number(data.subjectsCount ?? 6),
              modulesCount: Number(data.modulesCount ?? 24),
              avgMastery: Number(data.avgMastery ?? 80),
              published: Boolean(data.published),
            };
          })
          .sort((a, b) => a.grade - b.grade);
        onUpdate(grades);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
  },

  async toggleCurriculumGradePublished(item: AdminGradeCurriculum): Promise<void> {
    if (!auth.currentUser?.emailVerified) return;
    const gradeId = `grade-${item.grade}`;
    const path = `curriculumGrades/${gradeId}`;
    try {
      await setDoc(doc(db, 'curriculumGrades', gradeId), {
        grade: item.grade,
        activeStudents: item.activeStudents,
        subjectsCount: item.subjectsCount,
        modulesCount: item.modulesCount,
        avgMastery: item.avgMastery,
        published: !item.published,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  /**
   * Sinkronisasi real-time kode undangan sekolah khusus Admin (/invitationCodes).
   */
  subscribeInvitationCodes(onUpdate: (codes: InvitationCodeInfo[]) => void): Unsubscribe {
    const path = 'invitationCodes';
    const q = query(collection(db, path), limit(25));
    return onSnapshot(
      q,
      (snap) => {
        if (snap.empty) return;
        const list: InvitationCodeInfo[] = snap.docs
          .filter((d) => d.data().isActive === true)
          .map((d) => {
            const data = d.data();
            return {
              code: String(data.code ?? d.id),
              role: data.targetRole === 'admin' ? 'admin' : 'teacher',
              label: String(data.label ?? 'Kode Sekolah'),
              assignedClasses: Array.isArray(data.assignedClasses)
                ? data.assignedClasses.map(String)
                : ['4A'],
              schoolName: String(data.schoolName ?? DEMO_STAGE_INFO.schoolName),
            };
          });
        onUpdate(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
  },

  async createInvitationCodeAsAdmin(input: {
    code: string;
    role: 'teacher' | 'admin';
    label: string;
    assignedClasses: string[];
  }): Promise<{ ok: boolean; message: string }> {
    if (!auth.currentUser?.emailVerified) {
      return { ok: false, message: 'Verifikasi email Admin terlebih dahulu.' };
    }
    const cleanCode = input.code.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 32);
    if (cleanCode.length < 4) {
      return { ok: false, message: 'Kode undangan minimal 4 karakter (huruf kapital, angka, atau tanda hubung).' };
    }
    const cleanLabel = clampString(input.label, 80);
    if (cleanLabel.length < 2) {
      return { ok: false, message: 'Keterangan kode minimal 2 karakter.' };
    }
    const classes = input.assignedClasses
      .map((c) => c.trim().toUpperCase().replace(/[^A-Z0-9-]/g, ''))
      .filter((c) => c.length >= 2)
      .slice(0, 12);
    if (classes.length === 0) {
      return { ok: false, message: 'Masukkan minimal 1 kode kelas (contoh: 4A, 5A).' };
    }

    const path = `invitationCodes/${cleanCode}`;
    try {
      await setDoc(doc(db, 'invitationCodes', cleanCode), {
        code: cleanCode,
        targetRole: input.role,
        assignedClasses: classes,
        schoolName: DEMO_STAGE_INFO.schoolName,
        label: cleanLabel,
        isActive: true,
        createdAt: serverTimestamp(),
      });
      return { ok: true, message: `Kode ${cleanCode} berhasil disimpan permanen ke Cloud Firestore!` };
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  },

  /**
   * Inisialisasi kode undangan sekolah & kurikulum SD 1-6 ke Firestore (aksi eksplisit khusus Admin).
   */
  async seedSchoolDefaultsAsAdmin(): Promise<{ ok: boolean; message: string }> {
    if (!auth.currentUser?.emailVerified) {
      return { ok: false, message: 'Verifikasi email Admin terlebih dahulu.' };
    }
    try {
      const batch = writeBatch(db);
      for (const inv of DEMO_INVITATION_CODES) {
        batch.set(doc(db, 'invitationCodes', inv.code), {
          code: inv.code,
          targetRole: inv.role,
          assignedClasses: inv.assignedClasses,
          schoolName: inv.schoolName,
          label: inv.label,
          isActive: true,
          createdAt: serverTimestamp(),
        });
      }
      for (const g of INITIAL_ADMIN_CURRICULUM) {
        batch.set(doc(db, 'curriculumGrades', `grade-${g.grade}`), {
          grade: g.grade,
          activeStudents: g.activeStudents,
          subjectsCount: g.subjectsCount,
          modulesCount: g.modulesCount,
          avgMastery: g.avgMastery,
          published: g.published,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      return {
        ok: true,
        message: 'Kode undangan sekolah (GURU-SDN-4A, GURU-SDN-2B, ADMIN-SKA-2026) & kurikulum Kelas 1–6 berhasil disimpan permanen ke Firestore!',
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'invitationCodes');
    }
  },

  // Backward-compatible one-time read helper if needed by tests/scripts
  async loadClassMissionsOnce(classCode: string): Promise<ClassAnnouncement[]> {
    if (!auth.currentUser) return [];
    const path = 'classMissions';
    try {
      const q = query(collection(db, path), where('classCode', '==', classCode), limit(20));
      const snap = await getDocs(q);
      return snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          title: String(data.title ?? ''),
          classCode: String(data.classCode ?? classCode),
          subjectName: String(data.subjectName ?? 'Matematika'),
          dueLabel: String(data.dueLabel ?? 'Minggu ini'),
          completedCount: typeof data.completedCount === 'number' ? data.completedCount : 0,
          totalStudents: typeof data.totalStudents === 'number' ? data.totalStudents : 24,
        };
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  /**
   * Sinkronisasi real-time materi pembelajaran sesuai peran, jenjang kelas, dan izin akses (/learningMaterials).
   * Menggunakan query indeks tunggal (zero composite index) yang selaras 100% dengan firestore.rules.
   */
  subscribeLearningMaterials(
    params: {
      role: UserRole;
      grade?: number;
      classCode?: string;
      assignedClasses?: string[];
    },
    onUpdate: (materials: LearningMaterialRecord[]) => void
  ): Unsubscribe {
    const path = 'learningMaterials';
    let q;

    if (params.role === 'admin') {
      q = query(collection(db, path), limit(150));
    } else if (params.role === 'teacher') {
      const allowedGrades = extractAllowedGradesFromClasses(params.assignedClasses);
      if (allowedGrades.length === 0) {
        onUpdate([]);
        return () => {};
      }
      q = query(collection(db, path), where('grade', 'in', allowedGrades.slice(0, 6)), limit(120));
    } else if (params.role === 'parent') {
      q = query(collection(db, path), where('published', '==', true), limit(100));
    } else {
      const safeGrade = Math.max(1, Math.min(6, Math.round(params.grade ?? 4)));
      const safeClass = (params.classCode ?? `${safeGrade}A`).trim().toUpperCase();
      const scopeKeys = Array.from(new Set([`PUB_G${safeGrade}_ALL`, `PUB_G${safeGrade}_${safeClass}`]));
      q = query(
        collection(db, path),
        where('accessKeys', 'array-contains-any', scopeKeys),
        limit(100)
      );
    }

    return subscribeManagedQuery(q, path, (snap) => {
      const list: LearningMaterialRecord[] = snap.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        const grade = typeof data.grade === 'number' ? data.grade : 3;
        const published = Boolean(data.published);
        const allowedClassCodes = Array.isArray(data.allowedClassCodes)
          ? data.allowedClassCodes.map(String)
          : [];
        return {
          materialId: typeof data.materialId === 'string' ? data.materialId : d.id,
          subjectId: typeof data.subjectId === 'string' ? data.subjectId : 'matematika',
          grade,
          chapterNumber: typeof data.chapterNumber === 'number' ? data.chapterNumber : 1,
          chapterTitle: typeof data.chapterTitle === 'string' ? data.chapterTitle : 'Bab 1',
          subchapterOrder: typeof data.subchapterOrder === 'number' ? data.subchapterOrder : 1,
          subchapterTitle: typeof data.subchapterTitle === 'string' ? data.subchapterTitle : 'Submateri',
          title: typeof data.title === 'string' ? data.title : 'Materi Pembelajaran',
          explanation: typeof data.explanation === 'string' ? data.explanation : '',
          illustrationKey: typeof data.illustrationKey === 'string' ? data.illustrationKey : 'matematika',
          exampleQuestion: typeof data.exampleQuestion === 'string' ? data.exampleQuestion : '',
          exampleSteps: Array.isArray(data.exampleSteps) ? data.exampleSteps.map(String) : [],
          exampleAnswer: typeof data.exampleAnswer === 'string' ? data.exampleAnswer : '',
          videoUrl: typeof data.videoUrl === 'string' ? data.videoUrl : '',
          summaryPoints: Array.isArray(data.summaryPoints) ? data.summaryPoints.map(String) : [],
          practicePrompt: typeof data.practicePrompt === 'string' ? data.practicePrompt : '',
          practiceOptions: Array.isArray(data.practiceOptions) ? data.practiceOptions.map(String) : [],
          practiceCorrectIndex:
            typeof data.practiceCorrectIndex === 'number' ? data.practiceCorrectIndex : 0,
          practiceFeedbackCorrect:
            typeof data.practiceFeedbackCorrect === 'string' ? data.practiceFeedbackCorrect : '',
          practiceFeedbackRetry:
            typeof data.practiceFeedbackRetry === 'string' ? data.practiceFeedbackRetry : '',
          published,
          allowedClassCodes,
          accessKeys: Array.isArray(data.accessKeys)
            ? data.accessKeys.map(String)
            : buildAccessKeys(grade, published, allowedClassCodes),
          authorId: typeof data.authorId === 'string' ? data.authorId : 'kurikulum-ska',
          authorName: typeof data.authorName === 'string' ? data.authorName : 'Guru Smart Kids',
          source: 'cloud',
          updatedAtMs: extractTimestampMs(data.updatedAt),
        };
      });
      onUpdate(list);
    });
  },

  /**
   * Menambah atau memperbarui materi pembelajaran di Cloud Firestore (/learningMaterials/{materialId}).
   */
  async saveLearningMaterial(params: {
    materialId?: string;
    input: LearningMaterialInput;
    authorId: string;
    authorName: string;
  }): Promise<{ ok: boolean; message: string; record?: LearningMaterialRecord }> {
    const current = auth.currentUser;
    if (!current || !current.emailVerified) {
      return {
        ok: false,
        message: 'Email akun harus terverifikasi di Firebase Auth sebelum menyimpan materi ke Cloud.',
      };
    }

    const validation = validateLearningMaterialInput(params.input);
    if (!validation.valid) {
      const firstErr = Object.values(validation.errors)[0] ?? 'Periksa kembali isian formulir materi.';
      return { ok: false, message: firstErr };
    }

    const materialId =
      params.materialId && /^[a-zA-Z0-9_-]{3,128}$/.test(params.materialId)
        ? params.materialId
        : generateMaterialId(params.input.subjectId, params.input.grade, params.input.subchapterTitle);

    const safeGrade = Math.max(1, Math.min(6, Math.round(params.input.grade)));
    const allowedClassCodes = Array.from(
      new Set(
        params.input.allowedClassCodes
          .map((c) => c.trim().toUpperCase())
          .filter((c) => /^[1-6][A-D]$/.test(c) && Number(c[0]) === safeGrade)
      )
    ).slice(0, 12);
    const accessKeys = buildAccessKeys(safeGrade, params.input.published, allowedClassCodes);

    const cleanSteps = params.input.exampleSteps.map((s) => clampString(s, 280)).filter(Boolean).slice(0, 8);
    const cleanSummary = params.input.summaryPoints.map((s) => clampString(s, 280)).filter(Boolean).slice(0, 8);
    const cleanOptions = params.input.practiceOptions.map((o) => clampString(o, 280)).filter(Boolean).slice(0, 6);
    const safeCorrectIdx = Math.max(0, Math.min(cleanOptions.length - 1, Math.round(params.input.practiceCorrectIndex)));
    const cleanAuthorName = clampString(params.authorName || 'Guru Smart Kids', 80);

    const ref = doc(db, 'learningMaterials', materialId);
    const path = `learningMaterials/${materialId}`;

    try {
      const existingSnap = await getDoc(ref);
      const sharedFields = {
        subjectId: params.input.subjectId,
        grade: safeGrade,
        chapterNumber: Math.max(1, Math.min(20, Math.round(params.input.chapterNumber))),
        chapterTitle: clampString(params.input.chapterTitle, 120),
        subchapterOrder: Math.max(1, Math.min(30, Math.round(params.input.subchapterOrder))),
        subchapterTitle: clampString(params.input.subchapterTitle, 120),
        title: clampString(params.input.title, 140),
        explanation: clampString(params.input.explanation, 2000),
        illustrationKey: params.input.illustrationKey || params.input.subjectId,
        exampleQuestion: clampString(params.input.exampleQuestion, 400),
        exampleSteps: cleanSteps,
        exampleAnswer: clampString(params.input.exampleAnswer, 240),
        videoUrl: clampString(params.input.videoUrl, 300),
        summaryPoints: cleanSummary,
        practicePrompt: clampString(params.input.practicePrompt, 400),
        practiceOptions: cleanOptions,
        practiceCorrectIndex: safeCorrectIdx,
        practiceFeedbackCorrect: clampString(params.input.practiceFeedbackCorrect, 280),
        practiceFeedbackRetry: clampString(params.input.practiceFeedbackRetry, 280),
        published: Boolean(params.input.published),
        allowedClassCodes,
        accessKeys,
        updatedAt: serverTimestamp(),
      };

      if (existingSnap.exists()) {
        await updateDoc(ref, sharedFields);
      } else {
        await setDoc(ref, {
          materialId,
          ...sharedFields,
          authorId: current.uid,
          authorName: cleanAuthorName.length >= 2 ? cleanAuthorName : 'Guru Smart Kids',
          createdAt: serverTimestamp(),
        });
      }

      return {
        ok: true,
        message: existingSnap.exists()
          ? 'Perubahan materi berhasil disimpan permanen!'
          : 'Materi pembelajaran baru berhasil disimpan permanen!',
        record: {
          materialId,
          ...params.input,
          grade: safeGrade,
          exampleSteps: cleanSteps,
          summaryPoints: cleanSummary,
          practiceOptions: cleanOptions,
          practiceCorrectIndex: safeCorrectIdx,
          allowedClassCodes,
          accessKeys,
          authorId: existingSnap.exists() ? params.authorId : current.uid,
          authorName: cleanAuthorName,
          source: 'cloud',
          updatedAtMs: Date.now(),
        },
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  /**
   * Mengubah status publikasi (Publikasikan / Draf) materi secara instan di Cloud Firestore.
   */
  async toggleLearningMaterialPublished(
    material: LearningMaterialRecord,
    nextPublished: boolean,
    actor: { uid: string; name: string }
  ): Promise<{ ok: boolean; message: string }> {
    const res = await this.saveLearningMaterial({
      materialId: material.materialId,
      input: {
        subjectId: material.subjectId,
        grade: material.grade,
        chapterNumber: material.chapterNumber,
        chapterTitle: material.chapterTitle,
        subchapterOrder: material.subchapterOrder,
        subchapterTitle: material.subchapterTitle,
        title: material.title,
        explanation: material.explanation,
        illustrationKey: material.illustrationKey || material.subjectId,
        exampleQuestion: material.exampleQuestion,
        exampleSteps: material.exampleSteps,
        exampleAnswer: material.exampleAnswer,
        videoUrl: material.videoUrl,
        summaryPoints: material.summaryPoints,
        practicePrompt: material.practicePrompt,
        practiceOptions: material.practiceOptions,
        practiceCorrectIndex: material.practiceCorrectIndex,
        practiceFeedbackCorrect: material.practiceFeedbackCorrect,
        practiceFeedbackRetry: material.practiceFeedbackRetry,
        published: nextPublished,
        allowedClassCodes: material.allowedClassCodes,
      },
      authorId: actor.uid,
      authorName: actor.name,
    });
    return {
      ok: res.ok,
      message: res.ok
        ? nextPublished
          ? `Materi "${material.subchapterTitle}" berhasil dipublikasikan ke siswa Kelas ${material.grade}!`
          : `Materi "${material.subchapterTitle}" diubah menjadi Draf (disembunyikan dari siswa).`
        : res.message,
    };
  },

  /**
   * Menghapus dokumen materi dari Cloud Firestore (/learningMaterials/{materialId}).
   */
  async deleteLearningMaterial(materialId: string): Promise<{ ok: boolean; message: string }> {
    const current = auth.currentUser;
    if (!current || !current.emailVerified) {
      return { ok: false, message: 'Verifikasi email akun terlebih dahulu untuk menghapus materi.' };
    }
    const path = `learningMaterials/${materialId}`;
    try {
      await deleteDoc(doc(db, 'learningMaterials', materialId));
      return { ok: true, message: 'Materi berhasil dihapus.' };
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },

  /**
   * Menyinkronkan katalog 8 mata pelajaran & materi kurikulum Kelas 1–6 (sesuai izin peran) ke Cloud Firestore.
   */
  async seedSubjectsAndMaterialsToFirestore(params: {
    role: UserRole;
    subjects: SubjectData[];
    materials: LearningMaterialRecord[];
    actor: { uid: string; name: string };
  }): Promise<{ ok: boolean; message: string }> {
    const current = auth.currentUser;
    if (!current || !current.emailVerified) {
      return { ok: false, message: 'Verifikasi email akun terlebih dahulu.' };
    }

    try {
      const batch = writeBatch(db);
      let writtenCount = 0;

      if (params.role === 'admin') {
        params.subjects.forEach((subj, idx) => {
          batch.set(doc(db, 'subjects', subj.id), {
            subjectId: subj.id,
            name: clampString(subj.name, 80),
            shortName: clampString(subj.name.split(' ')[0] ?? subj.name, 40),
            description: clampString(subj.shortDesc, 280),
            icon: subj.icon ?? 'book-open',
            illustrationKey: subj.illustrationKey ?? subj.id,
            worldName: clampString(subj.islandName, 80),
            displayOrder: idx + 1,
            published: true,
            updatedAt: serverTimestamp(),
          });
          writtenCount += 1;
        });
      }

      const cleanAuthorName = clampString(params.actor.name || 'Tim Kurikulum SKA', 80);
      for (const m of params.materials.slice(0, 60)) {
        const accessKeys = buildAccessKeys(m.grade, m.published, m.allowedClassCodes);
        batch.set(doc(db, 'learningMaterials', m.materialId), {
          materialId: m.materialId,
          subjectId: m.subjectId,
          grade: m.grade,
          chapterNumber: m.chapterNumber,
          chapterTitle: clampString(m.chapterTitle, 120),
          subchapterOrder: m.subchapterOrder,
          subchapterTitle: clampString(m.subchapterTitle, 120),
          title: clampString(m.title, 140),
          explanation: clampString(m.explanation, 2000),
          illustrationKey: m.illustrationKey || m.subjectId,
          exampleQuestion: clampString(m.exampleQuestion, 400),
          exampleSteps: m.exampleSteps.slice(0, 8),
          exampleAnswer: clampString(m.exampleAnswer, 240),
          videoUrl: clampString(m.videoUrl, 300),
          summaryPoints: m.summaryPoints.slice(0, 8),
          practicePrompt: clampString(m.practicePrompt, 400),
          practiceOptions: m.practiceOptions.slice(0, 6),
          practiceCorrectIndex: m.practiceCorrectIndex,
          practiceFeedbackCorrect: clampString(m.practiceFeedbackCorrect, 280),
          practiceFeedbackRetry: clampString(m.practiceFeedbackRetry, 280),
          published: Boolean(m.published),
          allowedClassCodes: m.allowedClassCodes.slice(0, 12),
          accessKeys,
          authorId: current.uid,
          authorName: cleanAuthorName.length >= 2 ? cleanAuthorName : 'Tim Kurikulum SKA',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        writtenCount += 1;
      }

      await batch.commit();
      return {
        ok: true,
        message: `${writtenCount} dokumen mata pelajaran & materi berhasil disinkronkan permanen ke Cloud Firestore!`,
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'learningMaterials');
    }
  },

  // =========================================================================
  // TAHAP 6: INTERACTIVE QUIZ & EXAM SYSTEM FIRESTORE SYNC
  // =========================================================================

  /**
   * Sinkronisasi Bank Soal real-time sesuai peran & kelas siswa (/assessmentQuestions).
   */
  subscribeAssessmentQuestions(
    params: { role: UserRole; grade?: number; assignedClasses?: string[] },
    onUpdate: (questions: AssessmentQuestionRecord[]) => void
  ): Unsubscribe {
    const colRef = collection(db, 'assessmentQuestions');
    let q;

    if (params.role === 'admin' || params.role === 'parent') {
      q = query(colRef, limit(300));
    } else if (params.role === 'teacher') {
      const allowedGrades = extractAllowedGradesFromClasses(params.assignedClasses);
      if (allowedGrades.length === 0) {
        onUpdate([]);
        return () => {};
      }
      q = query(colRef, where('grade', 'in', allowedGrades), limit(300));
    } else if (params.role === 'student') {
      if (typeof params.grade !== 'number' || !Number.isFinite(params.grade) || params.grade < 1 || params.grade > 6) {
        onUpdate([]);
        return () => {};
      }
      const safeGrade = Math.max(1, Math.min(6, Math.round(params.grade)));
      q = query(
        colRef,
        where('accessKeys', 'array-contains', `PUB_G${safeGrade}_ALL`),
        limit(300)
      );
    } else {
      onUpdate([]);
      return () => {};
    }

    return subscribeManagedQuery(q, 'assessmentQuestions', (snap) => {
      const list: AssessmentQuestionRecord[] = snap.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        const updatedAt = data.updatedAt instanceof Timestamp ? data.updatedAt.toMillis() : Date.now();
        const grade = typeof data.grade === 'number' ? data.grade : 4;
        const published = Boolean(data.published);
        const imageSource =
          data.imageSource === 'document_extraction' ||
          data.imageSource === 'manual_upload' ||
          data.imageSource === 'none'
            ? data.imageSource
            : undefined;
        const imageMatchStatus =
          data.imageMatchStatus === 'verified' ||
          data.imageMatchStatus === 'needs_review' ||
          data.imageMatchStatus === 'manual'
            ? data.imageMatchStatus
            : undefined;
        return {
          questionId: typeof data.questionId === 'string' ? data.questionId : d.id,
          subjectId: typeof data.subjectId === 'string' ? data.subjectId : 'matematika',
          grade,
          chapterTitle: typeof data.chapterTitle === 'string' ? data.chapterTitle : 'Bab 1',
          subchapterTitle: typeof data.subchapterTitle === 'string' ? data.subchapterTitle : 'Subbab 1',
          type: (typeof data.type === 'string' ? data.type : 'multiple-choice') as AssessmentQuestionType,
          difficulty: (typeof data.difficulty === 'string' ? data.difficulty : 'mudah') as AssessmentDifficulty,
          weight: typeof data.weight === 'number' ? data.weight : 10,
          question: typeof data.question === 'string' ? data.question : '',
          storyContext: typeof data.storyContext === 'string' ? data.storyContext : '',
          imageKey: typeof data.imageKey === 'string' ? data.imageKey : '',
          ...(imageSource ? { imageSource } : {}),
          ...(imageMatchStatus ? { imageMatchStatus } : {}),
          ...(typeof data.imageConfidence === 'number' ? { imageConfidence: data.imageConfidence } : {}),
          ...(typeof data.imageMatchReason === 'string' ? { imageMatchReason: data.imageMatchReason } : {}),
          options: Array.isArray(data.options) ? data.options.filter((x): x is string => typeof x === 'string') : [],
          matchingLeft: Array.isArray(data.matchingLeft) ? data.matchingLeft.filter((x): x is string => typeof x === 'string') : [],
          matchingRight: Array.isArray(data.matchingRight) ? data.matchingRight.filter((x): x is string => typeof x === 'string') : [],
          answerKey:
            data.answerKey && typeof data.answerKey === 'object'
              ? (data.answerKey as AssessmentAnswerKey)
              : { correctIndex: 0 },
          essayRubric: Array.isArray(data.essayRubric)
            ? (data.essayRubric as EssayRubricItem[]).slice(0, 6)
            : undefined,
          explanation: typeof data.explanation === 'string' ? data.explanation : '',
          published,
          accessKeys: Array.isArray(data.accessKeys)
            ? data.accessKeys.filter((x): x is string => typeof x === 'string')
            : computeQuestionAccessKeys(grade, published),
          authorId: typeof data.authorId === 'string' ? data.authorId : 'system',
          authorName: typeof data.authorName === 'string' ? data.authorName : 'Orang Tua Smart Kids',
          source: 'cloud',
          updatedAtMs: updatedAt,
        };
      });
      onUpdate(list);
    });
  },

  /**
   * Menyimpan atau memperbarui soal di Bank Soal Cloud Firestore (/assessmentQuestions/{questionId}).
   */
  async saveAssessmentQuestion(params: {
    questionId?: string;
    input: AssessmentQuestionInput;
    authorId: string;
    authorName: string;
  }): Promise<{ ok: boolean; message: string; record?: AssessmentQuestionRecord }> {
    const validation = validateAssessmentQuestionInput(params.input);
    if (!validation.valid) {
      const firstErr = Object.values(validation.errors)[0] ?? 'Periksa kembali isian formulir soal.';
      return { ok: false, message: firstErr };
    }

    const safeGrade = Math.max(1, Math.min(6, Math.round(params.input.grade)));
    const questionId =
      params.questionId && /^[a-zA-Z0-9_-]{3,128}$/.test(params.questionId)
        ? params.questionId
        : generateQuestionId(params.input.subjectId, safeGrade, params.input.type);

    const accessKeys = computeQuestionAccessKeys(safeGrade, Boolean(params.input.published));
    const cleanOptions = params.input.options.map((o) => clampString(o, 240)).filter(Boolean).slice(0, 6);
    const cleanLeft = params.input.matchingLeft.map((o) => clampString(o, 160)).filter(Boolean).slice(0, 6);
    const cleanRight = params.input.matchingRight.map((o) => clampString(o, 160)).filter(Boolean).slice(0, 6);
    const cleanAuthorName = clampString(params.authorName || 'Orang Tua Smart Kids', 80);

    const sanitizedRecord: AssessmentQuestionRecord = {
      questionId,
      subjectId: params.input.subjectId,
      grade: safeGrade,
      chapterTitle: clampString(params.input.chapterTitle, 120),
      subchapterTitle: clampString(params.input.subchapterTitle, 120),
      type: params.input.type,
      difficulty: params.input.difficulty,
      weight: Math.max(1, Math.min(100, Math.round(params.input.weight))),
      question: clampString(params.input.question, 800),
      storyContext: clampString(params.input.storyContext || '', 1200),
      imageKey: clampString(params.input.imageKey || '', 800),
      options: cleanOptions,
      matchingLeft: cleanLeft,
      matchingRight: cleanRight,
      answerKey: params.input.answerKey,
      ...(params.input.essayRubric && params.input.essayRubric.length > 0
        ? {
            essayRubric: params.input.essayRubric
              .filter((r) => r.criterion.trim().length > 0 && Number(r.maxPoints) > 0)
              .slice(0, 6)
              .map((r, idx) => ({
                id: r.id || `rub_${idx + 1}`,
                criterion: clampString(r.criterion, 80),
                maxPoints: Math.max(1, Math.min(100, Math.round(Number(r.maxPoints)))),
                description: clampString(r.description || '', 240),
              })),
          }
        : {}),
      explanation: clampString(params.input.explanation, 1000),
      published: Boolean(params.input.published),
      accessKeys,
      authorId: params.authorId || 'local_teacher',
      authorName: cleanAuthorName.length >= 2 ? cleanAuthorName : 'Guru Smart Kids',
      source: 'cloud',
      updatedAtMs: Date.now(),
    };

    const current = auth.currentUser;
    if (!current || !current.emailVerified) {
      return {
        ok: true,
        message: 'Soal tersimpan untuk sesi ini! Verifikasi email agar soal langsung tersinkron ke seluruh perangkat via Cloud Firestore.',
        record: sanitizedRecord,
      };
    }

    const ref = doc(db, 'assessmentQuestions', questionId);
    const path = `assessmentQuestions/${questionId}`;

    try {
      const existingSnap = await getDoc(ref);
      const sharedFields: Record<string, unknown> = {
        subjectId: sanitizedRecord.subjectId,
        grade: sanitizedRecord.grade,
        chapterTitle: sanitizedRecord.chapterTitle,
        subchapterTitle: sanitizedRecord.subchapterTitle,
        type: sanitizedRecord.type,
        difficulty: sanitizedRecord.difficulty,
        weight: sanitizedRecord.weight,
        question: sanitizedRecord.question,
        storyContext: sanitizedRecord.storyContext,
        imageKey: sanitizedRecord.imageKey,
        options: sanitizedRecord.options,
        matchingLeft: sanitizedRecord.matchingLeft,
        matchingRight: sanitizedRecord.matchingRight,
        answerKey: sanitizedRecord.answerKey,
        explanation: sanitizedRecord.explanation,
        published: sanitizedRecord.published,
        accessKeys: sanitizedRecord.accessKeys,
        updatedAt: serverTimestamp(),
      };
      if (sanitizedRecord.essayRubric && sanitizedRecord.essayRubric.length > 0) {
        sharedFields.essayRubric = sanitizedRecord.essayRubric;
      }
      if (
        params.input.imageSource === 'document_extraction' ||
        params.input.imageSource === 'manual_upload' ||
        params.input.imageSource === 'none'
      ) {
        sharedFields.imageSource = params.input.imageSource;
        sanitizedRecord.imageSource = params.input.imageSource;
      }
      if (
        params.input.imageMatchStatus === 'verified' ||
        params.input.imageMatchStatus === 'needs_review' ||
        params.input.imageMatchStatus === 'manual'
      ) {
        sharedFields.imageMatchStatus = params.input.imageMatchStatus;
        sanitizedRecord.imageMatchStatus = params.input.imageMatchStatus;
      }
      if (
        typeof params.input.imageConfidence === 'number' &&
        Number.isFinite(params.input.imageConfidence)
      ) {
        const clampedConf = Math.max(0, Math.min(1, Number(params.input.imageConfidence.toFixed(3))));
        sharedFields.imageConfidence = clampedConf;
        sanitizedRecord.imageConfidence = clampedConf;
      }
      if (typeof params.input.imageMatchReason === 'string' && params.input.imageMatchReason.trim()) {
        const clampedReason = clampString(params.input.imageMatchReason.trim(), 320);
        sharedFields.imageMatchReason = clampedReason;
        sanitizedRecord.imageMatchReason = clampedReason;
      }

      if (existingSnap.exists()) {
        await updateDoc(ref, sharedFields);
      } else {
        await setDoc(ref, {
          questionId,
          ...sharedFields,
          authorId: current.uid,
          authorName: sanitizedRecord.authorName,
          createdAt: serverTimestamp(),
        });
      }

      return {
        ok: true,
        message: existingSnap.exists()
          ? 'Perubahan soal berhasil disimpan permanen ke Cloud Firestore!'
          : 'Soal baru berhasil ditambahkan ke Bank Soal Cloud Firestore!',
        record: { ...sanitizedRecord, authorId: existingSnap.exists() ? sanitizedRecord.authorId : current.uid },
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  async deleteAssessmentQuestion(questionId: string): Promise<{ ok: boolean; message: string }> {
    const current = auth.currentUser;
    if (!current || !current.emailVerified) {
      return { ok: true, message: 'Soal dihapus dari sesi aktif.' };
    }
    const path = `assessmentQuestions/${questionId}`;
    try {
      await deleteDoc(doc(db, 'assessmentQuestions', questionId));
      return { ok: true, message: 'Soal berhasil dihapus dari Cloud Firestore.' };
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },

  async deleteAssessmentQuestionsBatch(
    questionIds: string[]
  ): Promise<{
    ok: boolean;
    deletedIds: string[];
    skippedIds: string[];
    message: string;
  }> {
    const uniqueIds = Array.from(new Set(questionIds.map((id) => id.trim()).filter(Boolean)));
    if (uniqueIds.length === 0) {
      return {
        ok: true,
        deletedIds: [],
        skippedIds: [],
        message: 'Tidak ada soal cloud milik Anda yang perlu dihapus.',
      };
    }

    const current = auth.currentUser;
    if (!current || !current.emailVerified) {
      return {
        ok: true,
        deletedIds: uniqueIds,
        skippedIds: [],
        message: `${uniqueIds.length} soal dihapus dari sesi aktif.`,
      };
    }

    const deletedIds: string[] = [];
    const skippedIds: string[] = [];

    for (const chunk of chunkIds(uniqueIds, 150)) {
      try {
        const batch = writeBatch(db);
        for (const id of chunk) {
          batch.delete(doc(db, 'assessmentQuestions', id));
        }
        await batch.commit();
        deletedIds.push(...chunk);
      } catch {
        // Jika ada dokumen usang / tidak memiliki izin, hapus satu per satu agar sisa soal milik sendiri tetap terhapus.
        for (const id of chunk) {
          try {
            await deleteDoc(doc(db, 'assessmentQuestions', id));
            deletedIds.push(id);
          } catch {
            skippedIds.push(id);
          }
        }
      }
    }

    return {
      ok: true,
      deletedIds,
      skippedIds,
      message:
        skippedIds.length > 0
          ? `${deletedIds.length} soal dihapus dari Cloud Firestore, ${skippedIds.length} soal dilewati.`
          : `${deletedIds.length} soal berhasil dihapus dari Cloud Firestore.`,
    };
  },

  /**
   * Sinkronisasi aturan ujian guru (/assessmentPolicies).
   */
  subscribeAssessmentPolicies(
    params: { role: UserRole; grade?: number },
    onUpdate: (policies: Record<string, ExamPolicyConfig>) => void
  ): Unsubscribe {
    const colRef = collection(db, 'assessmentPolicies');
    const q =
      params.role === 'student'
        ? query(colRef, where('grade', '==', Math.max(1, Math.min(6, Math.round(params.grade ?? 4)))), limit(40))
        : query(colRef, limit(100));

    return subscribeManagedQuery(q, 'assessmentPolicies', (snap) => {
      const map: Record<string, ExamPolicyConfig> = {};
      for (const d of snap.docs) {
        const data = d.data() as Record<string, unknown>;
        const policyId = typeof data.policyId === 'string' ? data.policyId : d.id;
        const timerEnabled = typeof data.timerEnabled === 'boolean' ? data.timerEnabled : true;
        const timerMinutes = typeof data.timerMinutes === 'number' ? data.timerMinutes : 30;
        map[policyId] = {
          policyId,
          subjectId: typeof data.subjectId === 'string' ? data.subjectId : 'matematika',
          grade: typeof data.grade === 'number' ? data.grade : 4,
          timerEnabled,
          timerMinutes,
          evalTimerEnabled:
            typeof data.evalTimerEnabled === 'boolean' ? data.evalTimerEnabled : timerEnabled,
          evalTimerMinutes:
            typeof data.evalTimerMinutes === 'number' ? data.evalTimerMinutes : Math.min(timerMinutes, 15),
          allowResumeOnDisconnect:
            typeof data.allowResumeOnDisconnect === 'boolean' ? data.allowResumeOnDisconnect : true,
          resultPolicy: (typeof data.resultPolicy === 'string'
            ? data.resultPolicy
            : 'score-and-review') as ExamResultPolicy,
          passingScore: typeof data.passingScore === 'number' ? data.passingScore : 75,
          updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : undefined,
          updatedAtMs: data.updatedAt instanceof Timestamp ? data.updatedAt.toMillis() : Date.now(),
        };
      }
      onUpdate(map);
    });
  },

  async saveAssessmentPolicy(
    policy: ExamPolicyConfig,
    actorUid: string
  ): Promise<{ ok: boolean; message: string; policy: ExamPolicyConfig }> {
    const safeGrade = Math.max(1, Math.min(6, Math.round(policy.grade)));
    const policyId = `${policy.subjectId}_g${safeGrade}`;
    const cleanPolicy: ExamPolicyConfig = {
      policyId,
      subjectId: policy.subjectId,
      grade: safeGrade,
      timerEnabled: Boolean(policy.timerEnabled),
      timerMinutes: Math.max(1, Math.min(120, Math.round(policy.timerMinutes || 30))),
      evalTimerEnabled: Boolean(policy.evalTimerEnabled),
      evalTimerMinutes: Math.max(1, Math.min(120, Math.round(policy.evalTimerMinutes || 15))),
      allowResumeOnDisconnect: Boolean(policy.allowResumeOnDisconnect),
      resultPolicy: policy.resultPolicy,
      passingScore: Math.max(0, Math.min(100, Math.round(policy.passingScore))),
      updatedBy: actorUid,
      updatedAtMs: Date.now(),
    };

    try {
      const localKey = 'ska_exam_policies_v1';
      const existingRaw = localStorage.getItem(localKey);
      const existing = existingRaw ? (JSON.parse(existingRaw) as Record<string, ExamPolicyConfig>) : {};
      existing[policyId] = cleanPolicy;
      localStorage.setItem(localKey, JSON.stringify(existing));
    } catch {
      // Abaikan error localStorage
    }

    const current = auth.currentUser;
    if (!current || !current.emailVerified) {
      return {
        ok: true,
        message: 'Pengaturan waktu Mode Evaluasi & Ujian tersimpan! Verifikasi email agar tersinkron ke seluruh perangkat via Cloud Firestore.',
        policy: cleanPolicy,
      };
    }

    const ref = doc(db, 'assessmentPolicies', policyId);
    const path = `assessmentPolicies/${policyId}`;

    try {
      const snap = await getDoc(ref);
      const payload = {
        policyId,
        subjectId: cleanPolicy.subjectId,
        grade: cleanPolicy.grade,
        timerEnabled: cleanPolicy.timerEnabled,
        timerMinutes: cleanPolicy.timerMinutes,
        evalTimerEnabled: cleanPolicy.evalTimerEnabled,
        evalTimerMinutes: cleanPolicy.evalTimerMinutes,
        allowResumeOnDisconnect: cleanPolicy.allowResumeOnDisconnect,
        resultPolicy: cleanPolicy.resultPolicy,
        passingScore: cleanPolicy.passingScore,
        updatedBy: current.uid,
        updatedAt: serverTimestamp(),
      };
      if (snap.exists()) {
        await updateDoc(ref, {
          timerEnabled: payload.timerEnabled,
          timerMinutes: payload.timerMinutes,
          evalTimerEnabled: payload.evalTimerEnabled,
          evalTimerMinutes: payload.evalTimerMinutes,
          allowResumeOnDisconnect: payload.allowResumeOnDisconnect,
          resultPolicy: payload.resultPolicy,
          passingScore: payload.passingScore,
          updatedBy: payload.updatedBy,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, payload);
      }
      return {
        ok: true,
        message: 'Pengaturan waktu Mode Evaluasi & Ujian serta kebijakan hasil berhasil disimpan ke Cloud Firestore!',
        policy: cleanPolicy,
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  /**
   * Memuat sesi pengerjaan tersimpan (untuk fitur Resume saat koneksi terputus / muat ulang).
   */
  async loadAssessmentSession(
    studentId: string,
    sessionId: string
  ): Promise<AssessmentSessionRecord | null> {
    const storageKey = `ska_assess_session_${sessionId}`;
    let localSession: AssessmentSessionRecord | null = null;
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        localSession = JSON.parse(raw) as AssessmentSessionRecord;
      }
    } catch {
      localSession = null;
    }

    const current = auth.currentUser;
    if (!current || current.uid !== studentId) {
      return localSession;
    }

    try {
      const snap = await getDoc(doc(db, 'assessmentSessions', sessionId));
      if (snap.exists()) {
        const d = snap.data() as Record<string, unknown>;
        const cloudSession: AssessmentSessionRecord = {
          sessionId: typeof d.sessionId === 'string' ? d.sessionId : sessionId,
          studentId: typeof d.studentId === 'string' ? d.studentId : studentId,
          classCode: typeof d.classCode === 'string' ? d.classCode : '4A',
          subjectId: typeof d.subjectId === 'string' ? d.subjectId : 'matematika',
          grade: typeof d.grade === 'number' ? d.grade : 4,
          mode: (typeof d.mode === 'string' ? d.mode : 'ujian') as AssessmentMode,
          currentIndex: typeof d.currentIndex === 'number' ? d.currentIndex : 0,
          answers:
            d.answers && typeof d.answers === 'object'
              ? (d.answers as Record<string, StudentAnswerValue>)
              : {},
          remainingSeconds: typeof d.remainingSeconds === 'number' ? d.remainingSeconds : 0,
          allowResume: Boolean(d.allowResume),
          status: d.status === 'submitted' ? 'submitted' : 'in_progress',
          startedAtMs: d.startedAt instanceof Timestamp ? d.startedAt.toMillis() : Date.now(),
          updatedAtMs: d.updatedAt instanceof Timestamp ? d.updatedAt.toMillis() : Date.now(),
        };

        if (cloudSession.status === 'submitted') {
          try {
            localStorage.removeItem(storageKey);
          } catch {
            // ignore
          }
          return null;
        }

        if (!localSession || cloudSession.updatedAtMs >= localSession.updatedAtMs) {
          return cloudSession;
        }
      }
    } catch {
      // Gunakan cermin lokal saat offline / koneksi terputus
    }

    return localSession && localSession.status === 'in_progress' ? localSession : null;
  },

  /**
   * Penyimpanan jawaban otomatis ke cermin lokal + Cloud Firestore (/assessmentSessions/{sessionId}).
   */
  async saveAssessmentSession(session: AssessmentSessionRecord): Promise<void> {
    const storageKey = `ska_assess_session_${session.sessionId}`;
    try {
      if (session.status === 'submitted') {
        localStorage.removeItem(storageKey);
      } else {
        localStorage.setItem(storageKey, JSON.stringify(session));
      }
    } catch {
      // ignore localStorage quota error
    }

    const current = auth.currentUser;
    if (!current || !current.emailVerified || current.uid !== session.studentId) {
      return;
    }

    const ref = doc(db, 'assessmentSessions', session.sessionId);
    const path = `assessmentSessions/${session.sessionId}`;

    try {
      const snap = await getDoc(ref);
      const safeIndex = Math.max(0, Math.min(60, Math.round(session.currentIndex)));
      const safeRemaining = Math.max(0, Math.min(7200, Math.round(session.remainingSeconds)));

      if (!snap.exists()) {
        if (session.status !== 'in_progress') return;
        await setDoc(ref, {
          sessionId: session.sessionId,
          studentId: current.uid,
          classCode: /^[1-6][A-Z]$/.test(session.classCode) ? session.classCode : `${session.grade}A`,
          subjectId: session.subjectId,
          grade: Math.max(1, Math.min(6, Math.round(session.grade))),
          mode: session.mode,
          currentIndex: safeIndex,
          answers: session.answers,
          remainingSeconds: safeRemaining,
          allowResume: Boolean(session.allowResume),
          status: 'in_progress',
          startedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        const existingData = snap.data() as Record<string, unknown>;
        if (existingData.status !== 'in_progress') return;
        await updateDoc(ref, {
          currentIndex: safeIndex,
          answers: session.answers,
          remainingSeconds: safeRemaining,
          status: session.status,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  async clearAssessmentSession(studentId: string, sessionId: string): Promise<void> {
    try {
      localStorage.removeItem(`ska_assess_session_${sessionId}`);
    } catch {
      // ignore
    }
    const current = auth.currentUser;
    if (!current || !current.emailVerified || current.uid !== studentId) return;
    try {
      const ref = doc(db, 'assessmentSessions', sessionId);
      const snap = await getDoc(ref);
      if (snap.exists() && snap.data()?.status === 'in_progress') {
        await deleteDoc(ref);
      }
    } catch {
      // ignore cleanup error
    }
  },

  /**
   * Menyimpan hasil akhir & jawaban siswa secara permanen ke Cloud Firestore (/assessmentSubmissions/{submissionId})
   * sekaligus mengunci sesi in_progress menjadi submitted.
   */
  async submitAssessmentToFirestore(
    submission: AssessmentSubmissionRecord,
    sessionId?: string
  ): Promise<{ ok: boolean; syncedToCloud: boolean }> {
    if (sessionId) {
      try {
        localStorage.removeItem(`ska_assess_session_${sessionId}`);
      } catch {
        // ignore
      }
    }

    try {
      const localKey = 'ska_assessment_submissions_v1';
      const raw = localStorage.getItem(localKey);
      const list = raw ? (JSON.parse(raw) as AssessmentSubmissionRecord[]) : [];
      localStorage.setItem(localKey, JSON.stringify([submission, ...list].slice(0, 50)));
    } catch {
      // ignore
    }

    const current = auth.currentUser;
    if (!current || !current.emailVerified || current.uid !== submission.studentId) {
      return { ok: true, syncedToCloud: false };
    }

    const subRef = doc(db, 'assessmentSubmissions', submission.submissionId);
    const path = `assessmentSubmissions/${submission.submissionId}`;

    try {
      const batch = writeBatch(db);
      const safeGrade = Math.max(1, Math.min(6, Math.round(submission.grade)));
      batch.set(subRef, {
        submissionId: submission.submissionId,
        studentId: current.uid,
        studentName: clampString(submission.studentName || 'Siswa Smart Kids', 80),
        classCode: /^[1-6][A-Z]$/.test(submission.classCode) ? submission.classCode : `${safeGrade}A`,
        subjectId: submission.subjectId,
        subjectName: clampString(submission.subjectName, 80),
        grade: safeGrade,
        chapterTitle: clampString(submission.chapterTitle || 'Evaluasi Terpadu', 120),
        mode: submission.mode,
        resultPolicy: submission.resultPolicy,
        totalQuestions: Math.max(1, Math.min(60, Math.round(submission.totalQuestions))),
        answeredCount: Math.max(0, Math.min(submission.totalQuestions, Math.round(submission.answeredCount))),
        correctCount: Math.max(0, Math.min(submission.totalQuestions, Math.round(submission.correctCount))),
        earnedWeight: Math.max(0, Math.min(6000, Math.round(submission.earnedWeight))),
        totalWeight: Math.max(1, Math.min(6000, Math.round(submission.totalWeight))),
        score: Math.max(0, Math.min(100, Math.round(submission.score))),
        xpEarned: Math.max(0, Math.min(5000, Math.round(submission.xpEarned))),
        starsEarned: Math.max(0, Math.min(5, Math.round(submission.starsEarned))),
        durationSeconds: Math.max(0, Math.min(14400, Math.round(submission.durationSeconds))),
        answers: submission.answers,
        needsManualReview: Boolean(submission.needsManualReview),
        submittedAt: serverTimestamp(),
      });

      if (sessionId) {
        const sessRef = doc(db, 'assessmentSessions', sessionId);
        const sessSnap = await getDoc(sessRef);
        if (sessSnap.exists() && sessSnap.data()?.status === 'in_progress') {
          batch.update(sessRef, {
            status: 'submitted',
            updatedAt: serverTimestamp(),
          });
        }
      }

      await batch.commit();
      return { ok: true, syncedToCloud: true };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  /**
   * Sinkronisasi daftar hasil pengerjaan soal siswa sesuai peran (Siswa: miliknya, Guru: kelas ampuannya, Admin: semua).
   */
  subscribeAssessmentSubmissions(
    params: { role: UserRole; uid: string; assignedClasses?: string[] },
    onUpdate: (submissions: AssessmentSubmissionRecord[]) => void
  ): Unsubscribe {
    const colRef = collection(db, 'assessmentSubmissions');
    let q;

    if (params.role === 'admin') {
      q = query(colRef, limit(100));
    } else if (params.role === 'student') {
      q = query(colRef, where('studentId', '==', params.uid), limit(50));
    } else if (params.role === 'teacher') {
      const classes = (params.assignedClasses ?? []).slice(0, 10);
      if (classes.length === 0) {
        onUpdate([]);
        return () => {};
      }
      q = query(colRef, where('classCode', 'in', classes), limit(100));
    } else {
      onUpdate([]);
      return () => {};
    }

    return subscribeManagedQuery(q, 'assessmentSubmissions', (snap) => {
      const list: AssessmentSubmissionRecord[] = snap.docs
        .map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            submissionId: typeof data.submissionId === 'string' ? data.submissionId : d.id,
            studentId: typeof data.studentId === 'string' ? data.studentId : '',
            studentName: typeof data.studentName === 'string' ? data.studentName : 'Siswa',
            classCode: typeof data.classCode === 'string' ? data.classCode : '4A',
            subjectId: typeof data.subjectId === 'string' ? data.subjectId : 'matematika',
            subjectName: typeof data.subjectName === 'string' ? data.subjectName : 'Matematika',
            grade: typeof data.grade === 'number' ? data.grade : 4,
            chapterTitle: typeof data.chapterTitle === 'string' ? data.chapterTitle : 'Evaluasi',
            mode: (typeof data.mode === 'string' ? data.mode : 'kuis') as AssessmentMode,
            resultPolicy: (typeof data.resultPolicy === 'string'
              ? data.resultPolicy
              : 'score-and-review') as ExamResultPolicy,
            totalQuestions: typeof data.totalQuestions === 'number' ? data.totalQuestions : 1,
            answeredCount: typeof data.answeredCount === 'number' ? data.answeredCount : 0,
            correctCount: typeof data.correctCount === 'number' ? data.correctCount : 0,
            earnedWeight: typeof data.earnedWeight === 'number' ? data.earnedWeight : 0,
            totalWeight: typeof data.totalWeight === 'number' ? data.totalWeight : 100,
            score: typeof data.score === 'number' ? data.score : 0,
            xpEarned: typeof data.xpEarned === 'number' ? data.xpEarned : 0,
            starsEarned: typeof data.starsEarned === 'number' ? data.starsEarned : 0,
            durationSeconds: typeof data.durationSeconds === 'number' ? data.durationSeconds : 0,
            answers:
              data.answers && typeof data.answers === 'object'
                ? (data.answers as Record<string, StudentAnswerValue>)
                : {},
            needsManualReview: Boolean(data.needsManualReview),
            submittedAtMs: data.submittedAt instanceof Timestamp ? data.submittedAt.toMillis() : Date.now(),
          };
        })
        .sort((a, b) => b.submittedAtMs - a.submittedAtMs);
      onUpdate(list);
    });
  },

  /**
   * TAHAP 7: Menyimpan hasil penilaian otomatis ke koleksi `/assessment_results/{resultId}`
   * dengan ID deterministik `resultId === sessionId` agar satu sesi ujian tidak menghasilkan nilai ganda.
   */
  async saveAssessmentResultToFirestore(
    result: AssessmentResultRecord
  ): Promise<{ ok: boolean; duplicate: boolean; syncedToCloud: boolean; message: string }> {
    const localKey = 'ska_assessment_results_v1';
    let localList: AssessmentResultRecord[] = [];
    try {
      const raw = localStorage.getItem(localKey);
      localList = raw ? (JSON.parse(raw) as AssessmentResultRecord[]) : [];
    } catch {
      localList = [];
    }

    // Validasi anti-nilai ganda di penyimpanan lokal
    if (localList.some((r) => r.sessionId === result.sessionId || r.resultId === result.resultId)) {
      return {
        ok: false,
        duplicate: true,
        syncedToCloud: false,
        message: 'Sesi ujian ini sudah memiliki nilai tersimpan dan tidak dapat dinilai ganda.',
      };
    }

    const current = auth.currentUser;
    if (!current || !current.emailVerified || current.uid !== result.studentId) {
      try {
        localStorage.setItem(localKey, JSON.stringify([result, ...localList].slice(0, 100)));
      } catch {
        // ignore
      }
      return {
        ok: true,
        duplicate: false,
        syncedToCloud: false,
        message: 'Nilai tersimpan aman di perangkat ini.',
      };
    }

    const resRef = doc(db, 'assessment_results', result.resultId);
    const path = `assessment_results/${result.resultId}`;

    try {
      // Validasi anti-nilai ganda di Cloud Firestore lintas perangkat
      const existingSnap = await getDoc(resRef);
      if (existingSnap.exists()) {
        return {
          ok: false,
          duplicate: true,
          syncedToCloud: true,
          message: 'Sesi ujian ini sudah memiliki nilai tersimpan di Cloud Firestore dan tidak dapat dinilai ganda.',
        };
      }

      const safeGrade = Math.max(1, Math.min(6, Math.round(result.grade)));
      const safeTotalQ = Math.max(1, Math.min(60, Math.round(result.totalQuestions)));
      await setDoc(resRef, {
        resultId: result.resultId,
        sessionId: result.sessionId,
        studentId: current.uid,
        studentName: clampString(result.studentName || 'Siswa Smart Kids', 80),
        classCode: /^[1-6][A-Z]$/.test(result.classCode) ? result.classCode : `${safeGrade}A`,
        subjectId: result.subjectId,
        subjectName: clampString(result.subjectName, 80),
        grade: safeGrade,
        chapterTitle: clampString(result.chapterTitle || 'Evaluasi Terpadu', 120),
        subchapterTitles: result.subchapterTitles.slice(0, 30).map((s) => clampString(s, 120)),
        mode: result.mode,
        resultPolicy: result.resultPolicy,
        totalQuestions: safeTotalQ,
        answeredCount: Math.max(0, Math.min(safeTotalQ, Math.round(result.answeredCount))),
        correctCount: Math.max(0, Math.min(safeTotalQ, Math.round(result.correctCount))),
        incorrectCount: Math.max(0, Math.min(safeTotalQ, Math.round(result.incorrectCount))),
        unansweredCount: Math.max(0, Math.min(safeTotalQ, Math.round(result.unansweredCount))),
        pendingEssayCount: Math.max(0, Math.min(safeTotalQ, Math.round(result.pendingEssayCount))),
        earnedWeight: Math.max(0, Math.min(6000, Math.round(result.earnedWeight))),
        totalWeight: Math.max(1, Math.min(6000, Math.round(result.totalWeight))),
        objectiveEarnedWeight: Math.max(0, Math.min(6000, Math.round(result.objectiveEarnedWeight))),
        objectiveTotalWeight: Math.max(0, Math.min(6000, Math.round(result.objectiveTotalWeight))),
        objectiveScore: Math.max(0, Math.min(100, Math.round(result.objectiveScore))),
        finalScore: Math.max(0, Math.min(100, Math.round(result.finalScore))),
        accuracyPercent: Math.max(0, Math.min(100, Math.round(result.accuracyPercent))),
        predicate: result.predicate,
        durationSeconds: Math.max(0, Math.min(14400, Math.round(result.durationSeconds))),
        subchapterScores: result.subchapterScores.slice(0, 30),
        answers: result.answers,
        reviewStatus: result.reviewStatus,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      try {
        localStorage.setItem(localKey, JSON.stringify([result, ...localList].slice(0, 100)));
      } catch {
        // ignore
      }

      return {
        ok: true,
        duplicate: false,
        syncedToCloud: true,
        message: 'Nilai berhasil disimpan permanen ke tabel assessment_results.',
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  },

  /**
   * Sinkronisasi real-time daftar `assessment_results` sesuai peran (Siswa: miliknya, Guru: kelas ampuannya, Admin: semua).
   */
  subscribeAssessmentResults(
    params: { role: UserRole; uid: string; assignedClasses?: string[]; linkedStudentIds?: string[] },
    onUpdate: (results: AssessmentResultRecord[]) => void
  ): Unsubscribe {
    const colRef = collection(db, 'assessment_results');
    let q;

    if (params.role === 'admin') {
      q = query(colRef, limit(100));
    } else if (params.role === 'student') {
      q = query(colRef, where('studentId', '==', params.uid), limit(80));
    } else if (params.role === 'parent') {
      const childIds = (params.linkedStudentIds ?? []).filter(Boolean).slice(0, 10);
      if (childIds.length === 0) {
        onUpdate([]);
        return () => {};
      }
      q = query(colRef, where('studentId', 'in', childIds), limit(80));
    } else if (params.role === 'teacher') {
      const classes = (params.assignedClasses ?? []).slice(0, 10);
      if (classes.length === 0) {
        onUpdate([]);
        return () => {};
      }
      q = query(colRef, where('classCode', 'in', classes), limit(100));
    } else {
      onUpdate([]);
      return () => {};
    }

    const expectedUid = auth.currentUser?.uid ?? params.uid;
    let disposed = false;

    const rawUnsub = onSnapshot(
      q,
      (snap) => {
        if (disposed) return;
        const list: AssessmentResultRecord[] = snap.docs
          .map((d) => {
            const data = d.data() as Record<string, unknown>;
            const createdMs = data.createdAt instanceof Timestamp ? data.createdAt.toMillis() : Date.now();
            const updatedMs = data.updatedAt instanceof Timestamp ? data.updatedAt.toMillis() : createdMs;
            const reviewedMs = data.reviewedAt instanceof Timestamp ? data.reviewedAt.toMillis() : undefined;
            const finalScore = typeof data.finalScore === 'number' ? data.finalScore : 0;
            const totalQuestions = typeof data.totalQuestions === 'number' ? data.totalQuestions : 1;
            const correctCount = typeof data.correctCount === 'number' ? data.correctCount : 0;
            return {
              resultId: typeof data.resultId === 'string' ? data.resultId : d.id,
              sessionId: typeof data.sessionId === 'string' ? data.sessionId : d.id,
              studentId: typeof data.studentId === 'string' ? data.studentId : '',
              studentName: typeof data.studentName === 'string' ? data.studentName : 'Siswa',
              classCode: typeof data.classCode === 'string' ? data.classCode : '4A',
              subjectId: typeof data.subjectId === 'string' ? data.subjectId : 'matematika',
              subjectName: typeof data.subjectName === 'string' ? data.subjectName : 'Matematika',
              grade: typeof data.grade === 'number' ? data.grade : 4,
              chapterTitle: typeof data.chapterTitle === 'string' ? data.chapterTitle : 'Evaluasi',
              subchapterTitles: Array.isArray(data.subchapterTitles)
                ? data.subchapterTitles.filter((x): x is string => typeof x === 'string')
                : [],
              mode: (typeof data.mode === 'string' ? data.mode : 'kuis') as AssessmentMode,
              resultPolicy: (typeof data.resultPolicy === 'string'
                ? data.resultPolicy
                : 'score-and-review') as ExamResultPolicy,
              totalQuestions,
              answeredCount: typeof data.answeredCount === 'number' ? data.answeredCount : 0,
              correctCount,
              incorrectCount: typeof data.incorrectCount === 'number' ? data.incorrectCount : 0,
              unansweredCount: typeof data.unansweredCount === 'number' ? data.unansweredCount : 0,
              pendingEssayCount: typeof data.pendingEssayCount === 'number' ? data.pendingEssayCount : 0,
              earnedWeight: typeof data.earnedWeight === 'number' ? data.earnedWeight : 0,
              totalWeight: typeof data.totalWeight === 'number' ? data.totalWeight : 100,
              objectiveEarnedWeight:
                typeof data.objectiveEarnedWeight === 'number' ? data.objectiveEarnedWeight : 0,
              objectiveTotalWeight:
                typeof data.objectiveTotalWeight === 'number' ? data.objectiveTotalWeight : 100,
              objectiveScore: typeof data.objectiveScore === 'number' ? data.objectiveScore : finalScore,
              finalScore,
              accuracyPercent:
                typeof data.accuracyPercent === 'number'
                  ? data.accuracyPercent
                  : totalQuestions > 0
                    ? Math.round((correctCount / totalQuestions) * 100)
                    : 0,
              predicate: (typeof data.predicate === 'string'
                ? data.predicate
                : 'Perlu Latihan') as AssessmentResultRecord['predicate'],
              durationSeconds: typeof data.durationSeconds === 'number' ? data.durationSeconds : 0,
              subchapterScores: Array.isArray(data.subchapterScores)
                ? (data.subchapterScores as SubchapterScoreItem[])
                : [],
              answers:
                data.answers && typeof data.answers === 'object'
                  ? (data.answers as Record<string, StudentAnswerValue>)
                  : {},
              essayGrades:
                data.essayGrades && typeof data.essayGrades === 'object'
                  ? (data.essayGrades as Record<string, EssayRubricGradeEntry>)
                  : undefined,
              reviewStatus: (typeof data.reviewStatus === 'string'
                ? data.reviewStatus
                : 'auto_graded') as AssessmentReviewStatus,
              reviewedBy: typeof data.reviewedBy === 'string' ? data.reviewedBy : undefined,
              reviewedAtMs: reviewedMs,
              teacherFeedback: typeof data.teacherFeedback === 'string' ? data.teacherFeedback : undefined,
              createdAtMs: createdMs,
              updatedAtMs: updatedMs,
            };
          })
          .sort((a, b) => b.createdAtMs - a.createdAtMs);
        onUpdate(list);
      },
      (error) => {
        reportSnapshotError(expectedUid, () => disposed, error, OperationType.LIST, 'assessment_results');
      }
    );

    return activeFirestoreListeners.register(() => {
      disposed = true;
      rawUnsub();
    });
  },

  /**
   * Guru/Admin menyimpan penilaian rubrik soal uraian ke `/assessment_results/{resultId}`
   * tanpa mengubah jawaban siswa atau skor objektif.
   */
  async gradeAssessmentResultEssay(
    updatedResult: AssessmentResultRecord
  ): Promise<{ ok: boolean; message: string }> {
    try {
      const localKey = 'ska_assessment_results_v1';
      const raw = localStorage.getItem(localKey);
      const list = raw ? (JSON.parse(raw) as AssessmentResultRecord[]) : [];
      const next = list.some((r) => r.resultId === updatedResult.resultId)
        ? list.map((r) => (r.resultId === updatedResult.resultId ? updatedResult : r))
        : [updatedResult, ...list];
      localStorage.setItem(localKey, JSON.stringify(next.slice(0, 100)));
    } catch {
      // ignore
    }

    const current = auth.currentUser;
    if (!current || !current.emailVerified) {
      return {
        ok: true,
        message: 'Nilai rubrik uraian diperbarui di perangkat ini! Verifikasi email agar tersinkron ke Cloud Firestore.',
      };
    }

    const ref = doc(db, 'assessment_results', updatedResult.resultId);
    const path = `assessment_results/${updatedResult.resultId}`;
    try {
      await updateDoc(ref, {
        essayGrades: updatedResult.essayGrades ?? {},
        earnedWeight: Math.max(0, Math.min(updatedResult.totalWeight, Math.round(updatedResult.earnedWeight))),
        finalScore: Math.max(0, Math.min(100, Math.round(updatedResult.finalScore))),
        correctCount: Math.max(0, Math.min(updatedResult.totalQuestions, Math.round(updatedResult.correctCount))),
        accuracyPercent: Math.max(0, Math.min(100, Math.round(updatedResult.accuracyPercent))),
        pendingEssayCount: Math.max(0, Math.round(updatedResult.pendingEssayCount)),
        predicate: updatedResult.predicate,
        subchapterScores: updatedResult.subchapterScores.slice(0, 30),
        reviewStatus: 'graded',
        reviewedBy: clampString(updatedResult.reviewedBy || 'Guru Smart Kids', 80),
        reviewedAt: serverTimestamp(),
        teacherFeedback: clampString(updatedResult.teacherFeedback || '', 600),
        updatedAt: serverTimestamp(),
      });
      return {
        ok: true,
        message: 'Nilai rubrik uraian berhasil disimpan permanen ke Cloud Firestore!',
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  },

  /**
   * Menyinkronkan paket Bank Soal katalog ke Cloud Firestore (/assessmentQuestions).
   */
  async seedQuestionBankToFirestore(params: {
    questions: AssessmentQuestionRecord[];
    actor: { uid: string; name: string };
  }): Promise<{ ok: boolean; message: string }> {
    const current = auth.currentUser;
    if (!current || !current.emailVerified) {
      return { ok: false, message: 'Verifikasi email akun terlebih dahulu untuk sinkronisasi ke Firebase.' };
    }
    try {
      const batch = writeBatch(db);
      const cleanAuthorName = clampString(params.actor.name || 'Tim Kurikulum SKA', 80);
      let count = 0;
      for (const q of params.questions.slice(0, 60)) {
        const accessKeys = computeQuestionAccessKeys(q.grade, q.published);
        batch.set(doc(db, 'assessmentQuestions', q.questionId), {
          questionId: q.questionId,
          subjectId: q.subjectId,
          grade: q.grade,
          chapterTitle: clampString(q.chapterTitle, 120),
          subchapterTitle: clampString(q.subchapterTitle, 120),
          type: q.type,
          difficulty: q.difficulty,
          weight: q.weight,
          question: clampString(q.question, 800),
          storyContext: clampString(q.storyContext || '', 1200),
          imageKey: clampString(q.imageKey || '', 800),
          options: q.options.slice(0, 6),
          matchingLeft: q.matchingLeft.slice(0, 6),
          matchingRight: q.matchingRight.slice(0, 6),
          answerKey: q.answerKey,
          explanation: clampString(q.explanation, 1000),
          published: Boolean(q.published),
          accessKeys,
          authorId: current.uid,
          authorName: cleanAuthorName.length >= 2 ? cleanAuthorName : 'Tim Kurikulum SKA',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        count += 1;
      }
      await batch.commit();
      return {
        ok: true,
        message: `${count} soal (8 tipe soal) berhasil disinkronkan permanen ke Cloud Firestore!`,
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'assessmentQuestions');
    }
  },

  // =========================================================================
  // TAHAP 9: AI LEARNING DIAGNOSIS (/diagnosis_thresholds & /learning_diagnoses)
  // =========================================================================

  /**
   * Menyimpan konfigurasi ambang batas penguasaan guru/admin ke `/diagnosis_thresholds/{configId}`.
   */
  async saveDiagnosisThreshold(
    config: Omit<DiagnosisThresholdConfig, 'updatedAtMs'>
  ): Promise<{ ok: boolean; config: DiagnosisThresholdConfig; message: string }> {
    const localKey = 'ska_diagnosis_thresholds_v1';
    const fullConfig: DiagnosisThresholdConfig = {
      ...config,
      updatedAtMs: Date.now(),
    };
    try {
      const raw = localStorage.getItem(localKey);
      const list = raw ? (JSON.parse(raw) as DiagnosisThresholdConfig[]) : [];
      const next = [fullConfig, ...list.filter((c) => c.configId !== fullConfig.configId)].slice(0, 30);
      localStorage.setItem(localKey, JSON.stringify(next));
    } catch {
      // ignore local storage error
    }

    const current = auth.currentUser;
    if (!current || !current.emailVerified) {
      return {
        ok: true,
        config: fullConfig,
        message: 'Ambang batas penguasaan tersimpan di perangkat ini. Verifikasi email untuk sinkron ke Cloud Firestore.',
      };
    }

    const ref = doc(db, 'diagnosis_thresholds', fullConfig.configId);
    const path = `diagnosis_thresholds/${fullConfig.configId}`;
    try {
      await setDoc(ref, {
        configId: fullConfig.configId,
        subjectId: fullConfig.subjectId,
        grade: Math.max(0, Math.min(6, Math.round(fullConfig.grade))),
        masteredMin: Math.max(50, Math.min(100, Math.round(fullConfig.masteredMin))),
        developingMin: Math.max(10, Math.min(95, Math.round(fullConfig.developingMin))),
        minQuestionsRequired: Math.max(2, Math.min(20, Math.round(fullConfig.minQuestionsRequired))),
        minAttemptsRequired: Math.max(1, Math.min(10, Math.round(fullConfig.minAttemptsRequired))),
        updatedBy: current.uid,
        updatedAt: serverTimestamp(),
      });
      return {
        ok: true,
        config: fullConfig,
        message: 'Ambang batas penguasaan berhasil disimpan permanen ke Cloud Firestore!',
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  /**
   * Berlangganan konfigurasi ambang batas penguasaan yang berlaku.
   */
  subscribeDiagnosisThresholds(
    onUpdate: (configs: DiagnosisThresholdConfig[]) => void
  ): Unsubscribe {
    const q = query(collection(db, 'diagnosis_thresholds'), limit(30));
    return subscribeManagedQuery(q, 'diagnosis_thresholds', (snap) => {
      const list: DiagnosisThresholdConfig[] = snap.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          configId: typeof data.configId === 'string' ? data.configId : d.id,
          subjectId: typeof data.subjectId === 'string' ? data.subjectId : 'default',
          grade: typeof data.grade === 'number' ? data.grade : 0,
          masteredMin: typeof data.masteredMin === 'number' ? data.masteredMin : 85,
          developingMin: typeof data.developingMin === 'number' ? data.developingMin : 60,
          minQuestionsRequired:
            typeof data.minQuestionsRequired === 'number' ? data.minQuestionsRequired : 3,
          minAttemptsRequired:
            typeof data.minAttemptsRequired === 'number' ? data.minAttemptsRequired : 1,
          updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : '',
          updatedAtMs: data.updatedAt instanceof Timestamp ? data.updatedAt.toMillis() : Date.now(),
        };
      });
      try {
        if (list.length > 0) {
          localStorage.setItem('ska_diagnosis_thresholds_v1', JSON.stringify(list));
        }
      } catch {
        // ignore
      }
      onUpdate(list);
    });
  },

  /**
   * Menyimpan dokumen hasil diagnosis ringkas (terbatas/compact) ke `/learning_diagnoses/{studentId}`.
   */
  async saveLearningDiagnosis(
    diagnosis: LearningDiagnosisRecord
  ): Promise<{ ok: boolean; syncedToCloud: boolean; message: string }> {
    const localKey = 'ska_learning_diagnoses_v1';
    try {
      const raw = localStorage.getItem(localKey);
      const map = raw ? (JSON.parse(raw) as Record<string, LearningDiagnosisRecord>) : {};
      map[diagnosis.studentId] = diagnosis;
      localStorage.setItem(localKey, JSON.stringify(map));
    } catch {
      // ignore
    }

    const current = auth.currentUser;
    if (!current || !current.emailVerified || !diagnosis.studentId) {
      return {
        ok: true,
        syncedToCloud: false,
        message: 'Diagnosis belajar diperbarui di perangkat ini.',
      };
    }

    const safeGrade = Math.max(1, Math.min(6, Math.round(diagnosis.grade)));
    const safeClassCode = /^[1-6][A-Z]$/.test(diagnosis.classCode)
      ? diagnosis.classCode
      : `${safeGrade}A`;
    const ref = doc(db, 'learning_diagnoses', diagnosis.studentId);
    const path = `learning_diagnoses/${diagnosis.studentId}`;

    try {
      await setDoc(ref, {
        studentId: diagnosis.studentId,
        studentName: clampString(diagnosis.studentName || 'Siswa Smart Kids', 80),
        classCode: safeClassCode,
        grade: safeGrade,
        overallScore: Math.max(0, Math.min(100, Math.round(diagnosis.overallScore))),
        overallCategory: diagnosis.overallCategory,
        thresholds: {
          masteredMin: Math.max(50, Math.min(100, Math.round(diagnosis.thresholds.masteredMin))),
          developingMin: Math.max(10, Math.min(95, Math.round(diagnosis.thresholds.developingMin))),
          minQuestionsRequired: Math.max(
            2,
            Math.min(20, Math.round(diagnosis.thresholds.minQuestionsRequired))
          ),
          minAttemptsRequired: Math.max(
            1,
            Math.min(10, Math.round(diagnosis.thresholds.minAttemptsRequired))
          ),
        },
        totalAssessmentsAnalyzed: Math.max(0, Math.round(diagnosis.totalAssessmentsAnalyzed)),
        totalQuestionsAnalyzed: Math.max(0, Math.round(diagnosis.totalQuestionsAnalyzed)),
        sufficientData: Boolean(diagnosis.sufficientData),
        narrativeSummary: clampString(diagnosis.narrativeSummary || 'Diagnosis belum tersedia.', 500),
        subjectSummaries: diagnosis.subjectSummaries.slice(0, 10),
        submaterialDiagnoses: diagnosis.submaterialDiagnoses.slice(0, 30),
        errorPatterns: diagnosis.errorPatterns.slice(0, 5),
        recommendations: diagnosis.recommendations.slice(0, 8),
        trendPoints: diagnosis.trendPoints.slice(0, 20),
        dataBackedFindings: diagnosis.dataBackedFindings.slice(0, 8).map((s) => clampString(s, 220)),
        suspectedHypotheses: diagnosis.suspectedHypotheses.slice(0, 8).map((s) => clampString(s, 220)),
        lastAssessmentId: clampString(diagnosis.lastAssessmentId || '', 128),
        updatedAt: serverTimestamp(),
      });
      return {
        ok: true,
        syncedToCloud: true,
        message: 'Diagnosis belajar berhasil diperbarui & disimpan ke Cloud Firestore.',
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  /**
   * Berlangganan satu dokumen diagnosis siswa (untuk Siswa atau Orang Tua anak terhubung).
   */
  subscribeLearningDiagnosisForStudent(
    studentId: string,
    onUpdate: (record: LearningDiagnosisRecord | null) => void
  ): Unsubscribe {
    if (!studentId) {
      onUpdate(null);
      return () => {};
    }
    const path = `learning_diagnoses/${studentId}`;
    const expectedUid = auth.currentUser?.uid ?? studentId;
    const ref = doc(db, 'learning_diagnoses', studentId);
    let disposed = false;
    let retriedOnce = false;
    let currentUnsub: Unsubscribe | null = null;

    const attach = () => {
      if (disposed) return;
      currentUnsub = onSnapshot(
        ref,
        (snap) => {
          if (disposed) return;
          if (!snap.exists()) {
            onUpdate(null);
            return;
          }
          const data = snap.data() as Record<string, unknown>;
          const thRaw =
            data.thresholds && typeof data.thresholds === 'object'
              ? (data.thresholds as Partial<DiagnosisThresholdValues>)
              : {};
          onUpdate({
            studentId: typeof data.studentId === 'string' ? data.studentId : snap.id,
            studentName: typeof data.studentName === 'string' ? data.studentName : 'Siswa',
            classCode: typeof data.classCode === 'string' ? data.classCode : '4A',
            grade: typeof data.grade === 'number' ? data.grade : 4,
            overallScore: typeof data.overallScore === 'number' ? data.overallScore : 0,
            overallCategory: (typeof data.overallCategory === 'string'
              ? data.overallCategory
              : 'insufficient_data') as LearningDiagnosisRecord['overallCategory'],
            thresholds: {
              masteredMin: typeof thRaw.masteredMin === 'number' ? thRaw.masteredMin : 85,
              developingMin: typeof thRaw.developingMin === 'number' ? thRaw.developingMin : 60,
              minQuestionsRequired:
                typeof thRaw.minQuestionsRequired === 'number' ? thRaw.minQuestionsRequired : 3,
              minAttemptsRequired:
                typeof thRaw.minAttemptsRequired === 'number' ? thRaw.minAttemptsRequired : 1,
            },
            totalAssessmentsAnalyzed:
              typeof data.totalAssessmentsAnalyzed === 'number' ? data.totalAssessmentsAnalyzed : 0,
            totalQuestionsAnalyzed:
              typeof data.totalQuestionsAnalyzed === 'number' ? data.totalQuestionsAnalyzed : 0,
            sufficientData: Boolean(data.sufficientData),
            narrativeSummary: typeof data.narrativeSummary === 'string' ? data.narrativeSummary : '',
            subjectSummaries: Array.isArray(data.subjectSummaries)
              ? (data.subjectSummaries as LearningDiagnosisRecord['subjectSummaries'])
              : [],
            submaterialDiagnoses: Array.isArray(data.submaterialDiagnoses)
              ? (data.submaterialDiagnoses as LearningDiagnosisRecord['submaterialDiagnoses'])
              : [],
            errorPatterns: Array.isArray(data.errorPatterns)
              ? (data.errorPatterns as LearningDiagnosisRecord['errorPatterns'])
              : [],
            recommendations: Array.isArray(data.recommendations)
              ? (data.recommendations as LearningDiagnosisRecord['recommendations'])
              : [],
            trendPoints: Array.isArray(data.trendPoints)
              ? (data.trendPoints as LearningDiagnosisRecord['trendPoints'])
              : [],
            dataBackedFindings: Array.isArray(data.dataBackedFindings)
              ? data.dataBackedFindings.filter((s): s is string => typeof s === 'string')
              : [],
            suspectedHypotheses: Array.isArray(data.suspectedHypotheses)
              ? data.suspectedHypotheses.filter((s): s is string => typeof s === 'string')
              : [],
            lastAssessmentId: typeof data.lastAssessmentId === 'string' ? data.lastAssessmentId : '',
            updatedAtMs: data.updatedAt instanceof Timestamp ? data.updatedAt.toMillis() : Date.now(),
          });
        },
        (error) => {
          if (
            shouldIgnoreStaleListenerError({
              expectedUid,
              currentUid: auth.currentUser?.uid,
              isDisposed: disposed,
            })
          ) {
            return;
          }

          if (
            expectedUid !== studentId &&
            isFirestorePermissionDenied(error) &&
            !retriedOnce
          ) {
            retriedOnce = true;
            currentUnsub?.();
            currentUnsub = null;
            const linkRef = doc(db, 'parentLinks', `${expectedUid}_${studentId}`);
            void waitMs(350)
              .then(() => getDocFromServer(linkRef))
              .then((linkSnap) => {
                if (disposed || auth.currentUser?.uid !== expectedUid) return;
                if (linkSnap.exists()) {
                  attach();
                } else {
                  onUpdate(null);
                }
              })
              .catch(() => {
                reportSnapshotError(expectedUid, () => disposed, error, OperationType.GET, path);
              });
            return;
          }

          reportSnapshotError(expectedUid, () => disposed, error, OperationType.GET, path);
        }
      );
    };

    attach();

    return activeFirestoreListeners.register(() => {
      disposed = true;
      currentUnsub?.();
      currentUnsub = null;
    });
  },

  /**
   * Berlangganan daftar diagnosis kelas untuk Guru/Admin (terbatas `limit(80)`).
   */
  subscribeLearningDiagnosesForStaff(
    role: UserRole,
    assignedClasses: string[],
    onUpdate: (records: Record<string, LearningDiagnosisRecord>) => void
  ): Unsubscribe {
    const colRef = collection(db, 'learning_diagnoses');
    let q;
    if (role === 'admin') {
      q = query(colRef, limit(80));
    } else if (role === 'teacher') {
      const classes = assignedClasses.slice(0, 10);
      if (classes.length === 0) {
        onUpdate({});
        return () => {};
      }
      q = query(colRef, where('classCode', 'in', classes), limit(80));
    } else {
      onUpdate({});
      return () => {};
    }

    return onSnapshot(
      q,
      (snap) => {
        const map: Record<string, LearningDiagnosisRecord> = {};
        for (const d of snap.docs) {
          const data = d.data() as Record<string, unknown>;
          const thRaw =
            data.thresholds && typeof data.thresholds === 'object'
              ? (data.thresholds as Partial<DiagnosisThresholdValues>)
              : {};
          const sid = typeof data.studentId === 'string' ? data.studentId : d.id;
          map[sid] = {
            studentId: sid,
            studentName: typeof data.studentName === 'string' ? data.studentName : 'Siswa',
            classCode: typeof data.classCode === 'string' ? data.classCode : '4A',
            grade: typeof data.grade === 'number' ? data.grade : 4,
            overallScore: typeof data.overallScore === 'number' ? data.overallScore : 0,
            overallCategory: (typeof data.overallCategory === 'string'
              ? data.overallCategory
              : 'insufficient_data') as LearningDiagnosisRecord['overallCategory'],
            thresholds: {
              masteredMin: typeof thRaw.masteredMin === 'number' ? thRaw.masteredMin : 85,
              developingMin: typeof thRaw.developingMin === 'number' ? thRaw.developingMin : 60,
              minQuestionsRequired:
                typeof thRaw.minQuestionsRequired === 'number' ? thRaw.minQuestionsRequired : 3,
              minAttemptsRequired:
                typeof thRaw.minAttemptsRequired === 'number' ? thRaw.minAttemptsRequired : 1,
            },
            totalAssessmentsAnalyzed:
              typeof data.totalAssessmentsAnalyzed === 'number' ? data.totalAssessmentsAnalyzed : 0,
            totalQuestionsAnalyzed:
              typeof data.totalQuestionsAnalyzed === 'number' ? data.totalQuestionsAnalyzed : 0,
            sufficientData: Boolean(data.sufficientData),
            narrativeSummary: typeof data.narrativeSummary === 'string' ? data.narrativeSummary : '',
            subjectSummaries: Array.isArray(data.subjectSummaries)
              ? (data.subjectSummaries as LearningDiagnosisRecord['subjectSummaries'])
              : [],
            submaterialDiagnoses: Array.isArray(data.submaterialDiagnoses)
              ? (data.submaterialDiagnoses as LearningDiagnosisRecord['submaterialDiagnoses'])
              : [],
            errorPatterns: Array.isArray(data.errorPatterns)
              ? (data.errorPatterns as LearningDiagnosisRecord['errorPatterns'])
              : [],
            recommendations: Array.isArray(data.recommendations)
              ? (data.recommendations as LearningDiagnosisRecord['recommendations'])
              : [],
            trendPoints: Array.isArray(data.trendPoints)
              ? (data.trendPoints as LearningDiagnosisRecord['trendPoints'])
              : [],
            dataBackedFindings: Array.isArray(data.dataBackedFindings)
              ? data.dataBackedFindings.filter((s): s is string => typeof s === 'string')
              : [],
            suspectedHypotheses: Array.isArray(data.suspectedHypotheses)
              ? data.suspectedHypotheses.filter((s): s is string => typeof s === 'string')
              : [],
            lastAssessmentId: typeof data.lastAssessmentId === 'string' ? data.lastAssessmentId : '',
            updatedAtMs: data.updatedAt instanceof Timestamp ? data.updatedAt.toMillis() : Date.now(),
          };
        }
        onUpdate(map);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'learning_diagnoses');
      }
    );
  },

  // =========================================================================
  // BANK SOAL: CLOUD UPLOADED FILES ARCHIVE (/uploaded_files/{fileId})
  // =========================================================================

  /**
   * Menyimpan atau memperbarui metadata file asli Bank Soal di `/uploaded_files/{fileId}`
   * agar guru & admin dapat mengakses kembali file asli lintas perangkat.
   */
  async saveUploadedFileRecord(
    record: UploadedFileRecord
  ): Promise<{ ok: boolean; syncedToCloud: boolean; message: string }> {
    const current = auth.currentUser;
    if (!current || !current.emailVerified) {
      return {
        ok: true,
        syncedToCloud: false,
        message: 'Metadata file tercatat di sesi ini. Verifikasi email untuk sinkronisasi cloud lintas perangkat.',
      };
    }

    const safeFileId = /^[a-zA-Z0-9_-]{3,128}$/.test(record.fileId)
      ? record.fileId
      : `qfile_${Date.now()}`;
    const safeGrade = Math.max(1, Math.min(6, Math.round(Number(record.grade) || 4)));
    const safeOwnerName = clampString(record.ownerName || 'Guru Smart Kids', 80);
    const ref = doc(db, 'uploaded_files', safeFileId);
    const path = `uploaded_files/${safeFileId}`;

    try {
      const existingSnap = await getDoc(ref);
      if (existingSnap.exists()) {
        await updateDoc(ref, {
          extractedCount: Math.max(0, Math.min(200, Math.round(record.extractedCount))),
          publishedCount: Math.max(0, Math.min(200, Math.round(record.publishedCount))),
        });
      } else {
        await setDoc(ref, {
          fileId: safeFileId,
          originalName: clampString(record.originalName || 'dokumen', 180),
          extension: record.extension,
          mimeType: clampString(record.mimeType || 'application/octet-stream', 120),
          sizeBytes: Math.max(1, Math.min(15728640, Math.round(record.sizeBytes))),
          storagePath: clampString(record.storagePath, 320),
          downloadUrl: clampString(record.downloadUrl, 800),
          subjectId: record.subjectId,
          grade: safeGrade,
          chapterTitle: clampString(record.chapterTitle || '', 120),
          extractedCount: Math.max(0, Math.min(200, Math.round(record.extractedCount))),
          publishedCount: Math.max(0, Math.min(200, Math.round(record.publishedCount))),
          ownerUid: current.uid,
          ownerName: safeOwnerName.length >= 2 ? safeOwnerName : 'Guru Smart Kids',
          createdAt: serverTimestamp(),
        });
      }
      return {
        ok: true,
        syncedToCloud: true,
        message: 'File asli & riwayat unggahan tersimpan permanen di cloud.',
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  /**
   * Berlangganan daftar file soal cloud untuk Orang Tua (milik sendiri).
   */
  subscribeUploadedFiles(
    role: UserRole,
    uid: string,
    onUpdate: (files: UploadedFileRecord[]) => void
  ): Unsubscribe {
    if ((role !== 'parent' && role !== 'admin' && role !== 'teacher') || !uid) {
      onUpdate([]);
      return () => {};
    }

    const colRef = collection(db, 'uploaded_files');
    const q =
      role === 'admin'
        ? query(colRef, limit(80))
        : query(colRef, where('ownerUid', '==', uid), limit(80));

    return subscribeManagedQuery(q, 'uploaded_files', (snap) => {
      const list: UploadedFileRecord[] = snap.docs
        .map((d) => {
          const data = d.data() as Record<string, unknown>;
          const ext = typeof data.extension === 'string' ? data.extension : 'pdf';
          const safeExt: SupportedUploadFormat =
            ext === 'pdf' ||
            ext === 'docx' ||
            ext === 'xlsx' ||
            ext === 'pptx' ||
            ext === 'jpg' ||
            ext === 'png'
              ? ext
              : 'pdf';
          return {
            fileId: typeof data.fileId === 'string' ? data.fileId : d.id,
            originalName: typeof data.originalName === 'string' ? data.originalName : 'Dokumen',
            extension: safeExt,
            mimeType:
              typeof data.mimeType === 'string' ? data.mimeType : 'application/octet-stream',
            sizeBytes: typeof data.sizeBytes === 'number' ? data.sizeBytes : 0,
            storagePath: typeof data.storagePath === 'string' ? data.storagePath : '',
            downloadUrl: typeof data.downloadUrl === 'string' ? data.downloadUrl : '',
            subjectId: typeof data.subjectId === 'string' ? data.subjectId : 'matematika',
            grade: typeof data.grade === 'number' ? data.grade : 4,
            chapterTitle: typeof data.chapterTitle === 'string' ? data.chapterTitle : '',
            extractedCount: typeof data.extractedCount === 'number' ? data.extractedCount : 0,
            publishedCount: typeof data.publishedCount === 'number' ? data.publishedCount : 0,
            ownerUid: typeof data.ownerUid === 'string' ? data.ownerUid : uid,
            ownerName: typeof data.ownerName === 'string' ? data.ownerName : 'Orang Tua',
            createdAtMs:
              data.createdAt instanceof Timestamp ? data.createdAt.toMillis() : Date.now(),
          };
        })
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onUpdate(list);
    });
  },

  /**
   * Menghapus catatan file arsip cloud dari `/uploaded_files/{fileId}`.
   */
  async deleteUploadedFileRecord(
    fileId: string,
    options?: { knownOwnedByCurrentUser?: boolean }
  ): Promise<{ ok: boolean; message: string }> {
    const cleanFileId = fileId.trim();
    if (!isValidUploadedFileId(cleanFileId)) {
      return { ok: false, message: 'ID file arsip tidak valid.' };
    }
    const current = auth.currentUser;
    if (!current || !current.emailVerified) {
      return { ok: true, message: 'Catatan file dihapus dari sesi ini.' };
    }

    const path = `uploaded_files/${cleanFileId}`;
    const docRef = doc(db, 'uploaded_files', cleanFileId);
    const knownOwnedByCurrentUser = Boolean(options?.knownOwnedByCurrentUser);

    const cleanupChunks = async () => {
      try {
        const chunksSnap = await getDocs(
          query(
            collection(db, 'uploaded_files', cleanFileId, 'chunks'),
            where('ownerUid', '==', current.uid),
            limit(20)
          )
        );
        for (const chunkDoc of chunksSnap.docs) {
          await deleteDoc(chunkDoc.ref);
        }
      } catch {
        // Ignore if file was stored in Firebase Storage or parent/chunks already removed
      }
    };

    const deleteWithTokenRetry = async (): Promise<void> => {
      try {
        await deleteDoc(docRef);
      } catch (firstError) {
        if (current.emailVerified && isFirestorePermissionDenied(firstError)) {
          await current.getIdToken(true);
          await waitMs(350);
          await deleteDoc(docRef);
          return;
        }
        throw firstError;
      }
    };

    await cleanupChunks();

    try {
      await deleteWithTokenRetry();
      return { ok: true, message: 'Arsip file berhasil dihapus dari daftar cloud.' };
    } catch (error) {
      const permissionDenied = isFirestorePermissionDenied(error);
      if (permissionDenied && knownOwnedByCurrentUser) {
        try {
          const ownerSnap = await getDocs(
            query(
              collection(db, 'uploaded_files'),
              where('ownerUid', '==', current.uid),
              limit(80)
            )
          );
          const existsInOwnerCloudList = ownerSnap.docs.some((d) => {
            const data = d.data() as Record<string, unknown>;
            return d.id === cleanFileId || data.fileId === cleanFileId;
          });
          if (
            shouldTreatUploadedFileDeleteAsAlreadyRemoved({
              isPermissionDenied: permissionDenied,
              knownOwnedByCurrentUser,
              existsInOwnerCloudList,
            })
          ) {
            return {
              ok: true,
              message: 'Arsip file sudah tidak ada di cloud dan dihapus dari daftar.',
            };
          }
        } catch {
          // Fall through to handleFirestoreError below so genuine errors remain visible
        }
      }
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },

  // =========================================================================
  // JADWAL BELAJAR HARIAN (/studySchedules/{scheduleId})
  // =========================================================================

  /**
   * Berlangganan jadwal belajar harian secara real-time untuk Anak & Orang Tua.
   */
  subscribeStudySchedules(
    params: { role: UserRole; uid: string; linkedStudentIds?: string[] },
    onUpdate: (schedules: StudyScheduleItem[]) => void
  ): Unsubscribe {
    if (!params.uid) {
      onUpdate([]);
      return () => {};
    }

    const colRef = collection(db, 'studySchedules');
    const q =
      params.role === 'student'
        ? query(colRef, where('studentId', '==', params.uid), limit(80))
        : query(colRef, where('parentId', '==', params.uid), limit(80));

    const expectedUid = auth.currentUser?.uid ?? params.uid;
    let disposed = false;

    const rawUnsub = onSnapshot(
      q,
      (snap) => {
        if (disposed) return;
        const list: StudyScheduleItem[] = snap.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          const dayRaw = typeof data.dayOfWeek === 'string' ? data.dayOfWeek : 'senin';
          const safeDay: StudyDayOfWeek =
            dayRaw === 'senin' ||
            dayRaw === 'selasa' ||
            dayRaw === 'rabu' ||
            dayRaw === 'kamis' ||
            dayRaw === 'jumat' ||
            dayRaw === 'sabtu' ||
            dayRaw === 'minggu'
              ? dayRaw
              : 'senin';
          const actRaw = typeof data.activityType === 'string' ? data.activityType : 'materi';
          const safeAct: StudyScheduleActivityType =
            actRaw === 'materi' ||
            actRaw === 'game' ||
            actRaw === 'latihan' ||
            actRaw === 'evaluasi'
              ? actRaw
              : 'materi';
          return {
            scheduleId: typeof data.scheduleId === 'string' ? data.scheduleId : d.id,
            studentId: typeof data.studentId === 'string' ? data.studentId : params.uid,
            studentName: typeof data.studentName === 'string' ? data.studentName : 'Anak',
            parentId: typeof data.parentId === 'string' ? data.parentId : '',
            topicTitle:
              typeof data.title === 'string'
                ? data.title
                : typeof data.topicTitle === 'string'
                  ? data.topicTitle
                  : 'Sesi Belajar',
            subjectId: typeof data.subjectId === 'string' ? data.subjectId : 'matematika',
            subjectName: typeof data.subjectName === 'string' ? data.subjectName : 'Matematika',
            activityType: safeAct,
            dayOfWeek: safeDay,
            startTime: typeof data.startTime === 'string' ? data.startTime : '16:00',
            durationMinutes: typeof data.durationMinutes === 'number' ? data.durationMinutes : 30,
            notes: typeof data.notes === 'string' ? data.notes : '',
            completedDates: Array.isArray(data.completedDates)
              ? data.completedDates.filter((x): x is string => typeof x === 'string').slice(0, 60)
              : [],
            createdAtMs:
              data.createdAt instanceof Timestamp ? data.createdAt.toMillis() : Date.now(),
            updatedAtMs:
              data.updatedAt instanceof Timestamp ? data.updatedAt.toMillis() : Date.now(),
          };
        });
        onUpdate(sortStudySchedules(list));
      },
      (error) => {
        reportSnapshotError(expectedUid, () => disposed, error, OperationType.LIST, 'studySchedules');
      }
    );

    return activeFirestoreListeners.register(() => {
      disposed = true;
      rawUnsub();
    });
  },

  /**
   * Menyimpan atau memperbarui satu item Jadwal Belajar di Cloud Firestore (/studySchedules/{scheduleId}).
   */
  async saveStudySchedule(params: {
    scheduleId?: string;
    input: StudyScheduleInput;
    actorUid: string;
    actorRole: UserRole;
    actorName: string;
    studentName: string;
    subjectName: string;
    existingCompletedDates?: string[];
  }): Promise<{ ok: boolean; message: string; record?: StudyScheduleItem }> {
    const validation = validateStudyScheduleInput(params.input);
    if (!validation.valid) {
      const firstErr = Object.values(validation.errors)[0] ?? 'Periksa isian jadwal belajar.';
      return { ok: false, message: firstErr };
    }

    const scheduleId =
      params.scheduleId && /^[a-zA-Z0-9_-]{3,128}$/.test(params.scheduleId)
        ? params.scheduleId
        : `sched_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    const cleanStudentId = params.input.studentId.trim() || params.actorUid;
    const parentId = params.actorRole === 'parent' ? params.actorUid : '';
    const cleanCompleted = (params.existingCompletedDates ?? [])
      .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
      .slice(-60);
    const createdByName = clampString(params.actorName || 'Orang Tua', 80);

    const record: StudyScheduleItem = {
      scheduleId,
      studentId: cleanStudentId,
      studentName: clampString(params.studentName || 'Anak', 80),
      parentId,
      topicTitle: clampString(params.input.topicTitle, 120),
      subjectId: params.input.subjectId,
      subjectName: clampString(params.subjectName || 'Matematika', 60),
      activityType: params.input.activityType,
      dayOfWeek: params.input.dayOfWeek,
      startTime: params.input.startTime,
      durationMinutes: Math.max(10, Math.min(180, Math.round(params.input.durationMinutes))),
      notes: clampString(params.input.notes ?? '', 240),
      completedDates: cleanCompleted,
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    };

    const current = auth.currentUser;
    if (!current || !current.emailVerified) {
      return {
        ok: true,
        message: 'Jadwal belajar disimpan di sesi lokal.',
        record,
      };
    }

    const ref = doc(db, 'studySchedules', scheduleId);
    const path = `studySchedules/${scheduleId}`;

    try {
      const snap = await getDoc(ref);
      if (snap.exists()) {
        await updateDoc(ref, {
          title: record.topicTitle,
          subjectId: record.subjectId,
          subjectName: record.subjectName,
          activityType: record.activityType,
          dayOfWeek: record.dayOfWeek,
          startTime: record.startTime,
          durationMinutes: record.durationMinutes,
          notes: record.notes,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          scheduleId: record.scheduleId,
          studentId: record.studentId,
          studentName: record.studentName,
          parentId: record.parentId,
          title: record.topicTitle,
          subjectId: record.subjectId,
          subjectName: record.subjectName,
          activityType: record.activityType,
          dayOfWeek: record.dayOfWeek,
          startTime: record.startTime,
          durationMinutes: record.durationMinutes,
          notes: record.notes,
          completedDates: record.completedDates,
          createdByUid: current.uid,
          createdByName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      return {
        ok: true,
        message: 'Jadwal belajar berhasil disimpan permanen ke Cloud Firestore!',
        record,
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  /**
   * Menandai / membatalkan penyelesaian jadwal belajar pada tanggal tertentu.
   */
  async toggleStudyScheduleCompletedDate(
    scheduleId: string,
    completedDates: string[]
  ): Promise<{ ok: boolean; message: string }> {
    const cleanDates = completedDates.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).slice(-60);
    const current = auth.currentUser;
    if (!current || !current.emailVerified) {
      return { ok: true, message: 'Status jadwal diperbarui.' };
    }
    const path = `studySchedules/${scheduleId}`;
    try {
      await updateDoc(doc(db, 'studySchedules', scheduleId), {
        completedDates: cleanDates,
        updatedAt: serverTimestamp(),
      });
      return { ok: true, message: 'Status jadwal berhasil diperbarui!' };
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  },

  /**
   * Menghapus satu jadwal belajar dari Cloud Firestore.
   */
  async deleteStudySchedule(scheduleId: string): Promise<{ ok: boolean; message: string }> {
    const current = auth.currentUser;
    if (!current || !current.emailVerified) {
      return { ok: true, message: 'Jadwal dihapus dari sesi ini.' };
    }
    const path = `studySchedules/${scheduleId}`;
    try {
      await deleteDoc(doc(db, 'studySchedules', scheduleId));
      return { ok: true, message: 'Jadwal belajar berhasil dihapus.' };
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },
};
