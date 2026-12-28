import type {
  AppPage,
  ParentChildSummary,
  ParentRegisterInput,
  StudentRegisterInput,
  TeacherRegisterInput,
  TeacherStudentItem,
  UserRole,
} from '../types/app';
import type { ValidationResult } from './learningEngine';

const PUBLIC_PAGES: ReadonlySet<AppPage> = new Set(['splash', 'login', 'register']);

const ROLE_ALLOWED_PAGES: Record<UserRole, ReadonlySet<AppPage>> = {
  student: new Set([
    'student-dashboard',
    'learning-world',
    'subject',
    'learning-material',
    'edu-games',
    'quiz',
    'student-progress',
    'study-schedule',
    'profile',
    'settings',
  ]),
  parent: new Set([
    'parent-dashboard',
    'question-bank',
    'study-schedule',
    'student-progress',
    'learning-world',
    'subject',
    'learning-material',
    'profile',
    'settings',
  ]),
  // Peran guru & admin telah dihilangkan; akun lama dialihkan aman ke hak akses Orang Tua
  teacher: new Set([
    'parent-dashboard',
    'question-bank',
    'study-schedule',
    'student-progress',
    'learning-world',
    'subject',
    'learning-material',
    'profile',
    'settings',
  ]),
  admin: new Set([
    'parent-dashboard',
    'question-bank',
    'study-schedule',
    'student-progress',
    'learning-world',
    'subject',
    'learning-material',
    'profile',
    'settings',
  ]),
};

export function normalizeActiveRole(role: UserRole): 'student' | 'parent' {
  return role === 'student' ? 'student' : 'parent';
}

const ROLE_DISPLAY_NAMES: Record<UserRole, string> = {
  student: 'Anak (Siswa)',
  parent: 'Orang Tua',
  teacher: 'Orang Tua',
  admin: 'Orang Tua',
};

const PAGE_OWNER_LABELS: Partial<Record<AppPage, string>> = {
  'student-dashboard': 'Dashboard Anak (khusus akun Siswa)',
  'parent-dashboard': 'Pantau Anak (khusus akun Orang Tua)',
  'question-bank': 'Upload & Kelola Soal (khusus akun Orang Tua)',
  'edu-games': 'Game Edukasi (khusus akun Anak)',
  'study-schedule': 'Jadwal Belajar',
  'learning-material': 'Materi Belajar Interaktif',
  quiz: 'Latihan & Evaluasi Anak',
  'teacher-dashboard': 'halaman yang sudah tidak tersedia',
  'admin-dashboard': 'halaman yang sudah tidak tersedia',
  'material-management': 'halaman yang sudah tidak tersedia',
};

/**
 * Memeriksa apakah pengguna dengan peran tertentu berhak mengakses halaman target.
 */
export function canAccessPage(
  role: UserRole | null,
  page: AppPage,
  isAuthenticated: boolean
): boolean {
  if (PUBLIC_PAGES.has(page)) return true;
  if (!isAuthenticated || !role) return false;
  return ROLE_ALLOWED_PAGES[role].has(page);
}

/**
 * Menghasilkan alasan penolakan akses yang ramah dan jelas untuk ditampilkan oleh Route Guard.
 */
export function getAccessDeniedReason(role: UserRole | null, page: AppPage): string {
  if (!role) {
    return 'Silakan masuk terlebih dahulu menggunakan akun Smart Kids Academy untuk membuka halaman ini.';
  }
  const pageLabel = PAGE_OWNER_LABELS[page] ?? 'halaman tersebut';
  return `Akun dengan peran ${ROLE_DISPLAY_NAMES[role]} tidak memiliki izin untuk membuka ${pageLabel}.`;
}

/**
 * Membatasi data anak pada Dashboard Orang Tua hanya untuk siswa yang terhubung.
 */
export function filterChildrenForParent(
  allChildren: ParentChildSummary[],
  linkedStudentIds: string[] | undefined
): ParentChildSummary[] {
  if (!linkedStudentIds || linkedStudentIds.length === 0) return [];
  const allowed = new Set(linkedStudentIds);
  return allChildren.filter((child) => allowed.has(child.id));
}

/**
 * Menentukan ID anak aktif yang aman untuk akun Orang Tua (tetap sinkron lintas halaman).
 */
export function resolveActiveParentChildId(
  children: ParentChildSummary[],
  requestedId: string | undefined | null
): string {
  if (children.length === 0) return '';
  if (requestedId && children.some((c) => c.id === requestedId)) {
    return requestedId;
  }
  return children[0].id;
}

/**
 * Membatasi data siswa pada Dashboard Guru hanya untuk kelas yang menjadi tanggung jawabnya.
 * Admin dapat melihat seluruh kelas di sekolah.
 */
export function filterStudentsForTeacher(
  allStudents: TeacherStudentItem[],
  role: UserRole,
  assignedClasses: string[] | undefined
): TeacherStudentItem[] {
  if (role === 'admin') return allStudents;
  if (!assignedClasses || assignedClasses.length === 0) return [];
  const allowedClasses = new Set(assignedClasses.map((c) => c.toUpperCase()));
  return allStudents.filter((stu) => allowedClasses.has(stu.classCode.toUpperCase()));
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_PATTERN = /^[a-zA-Z0-9_]{3,32}$/;

/**
 * Validasi login email dan password untuk Firebase Auth.
 */
export function validateLoginEmailPassword(email: string, password: string): ValidationResult {
  const errors: Record<string, string> = {};
  const trimmedEmail = email.trim();

  if (!trimmedEmail) {
    errors.email = 'Email wajib diisi.';
  } else if (trimmedEmail.length > 160 || !EMAIL_PATTERN.test(trimmedEmail)) {
    errors.email = 'Format email belum benar (contoh: bima@smartkids.id).';
  }

  if (!password) {
    errors.password = 'Kata sandi wajib diisi.';
  } else if (password.length < 6) {
    errors.password = 'Kata sandi minimal 6 karakter.';
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

/**
 * Validasi formulir registrasi khusus SISWA (nama lengkap, username, email, password, tanggal lahir, jenjang kelas, avatar).
 */
export function validateStudentRegistration(input: StudentRegisterInput): ValidationResult {
  const errors: Record<string, string> = {};
  const trimmedName = input.fullName.trim();

  if (!trimmedName || trimmedName.length < 2) {
    errors.fullName = 'Nama lengkap siswa minimal 2 karakter.';
  } else if (trimmedName.length > 80) {
    errors.fullName = 'Nama lengkap maksimal 80 karakter.';
  }

  const uname = input.username.trim();
  if (!uname) {
    errors.username = 'Username wajib diisi.';
  } else if (!USERNAME_PATTERN.test(uname)) {
    errors.username = 'Username 3–32 karakter (hanya huruf, angka, atau garis bawah).';
  }

  const email = input.email.trim();
  if (!email) {
    errors.email = 'Email wajib diisi.';
  } else if (email.length > 160 || !EMAIL_PATTERN.test(email)) {
    errors.email = 'Format email belum sesuai (contoh: raka@smartkids.id).';
  }

  if (!input.password || input.password.length < 8) {
    errors.password = 'Kata sandi minimal 8 karakter agar akun aman.';
  }

  if (!input.birthDate) {
    errors.birthDate = 'Tanggal lahir wajib diisi.';
  } else {
    const parsed = new Date(input.birthDate);
    const now = new Date();
    if (Number.isNaN(parsed.getTime()) || parsed >= now) {
      errors.birthDate = 'Tanggal lahir harus valid dan sebelum hari ini.';
    }
  }

  if (!Number.isInteger(input.grade) || input.grade < 1 || input.grade > 6) {
    errors.grade = 'Pilih jenjang kelas SD antara Kelas 1 sampai Kelas 6.';
  }

  if (!input.avatarId) {
    errors.avatarId = 'Pilih salah satu avatar karakter 3D.';
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

/**
 * Validasi formulir registrasi khusus ORANG TUA (nama, WhatsApp, email, password; kode anak opsional).
 */
export function validateParentRegistration(input: ParentRegisterInput): ValidationResult {
  const errors: Record<string, string> = {};
  const trimmedName = input.fullName.trim();

  if (!trimmedName || trimmedName.length < 2) {
    errors.fullName = 'Nama lengkap orang tua minimal 2 karakter.';
  } else if (trimmedName.length > 80) {
    errors.fullName = 'Nama lengkap maksimal 80 karakter.';
  }

  const rawWa = (input.whatsappNumber ?? '').trim();
  const digitsWa = rawWa.replace(/[\s\-()+]/g, '');
  if (!rawWa) {
    errors.whatsappNumber = 'Nomor WhatsApp wajib diisi.';
  } else if (!/^(0|62)[0-9]{8,14}$/.test(digitsWa)) {
    errors.whatsappNumber = 'Masukkan nomor WhatsApp aktif yang valid (contoh: 0812 3456 7890).';
  }

  const email = input.email.trim();
  if (!email) {
    errors.email = 'Email wajib diisi.';
  } else if (email.length > 160 || !EMAIL_PATTERN.test(email)) {
    errors.email = 'Format email belum sesuai.';
  }

  if (!input.password || input.password.length < 8) {
    errors.password = 'Kata sandi minimal 8 karakter agar akun aman.';
  }

  const code = (input.childLinkCode ?? '').trim().toUpperCase();
  if (code && (code.length < 6 || code.length > 24 || !/^SKA-[A-Z0-9-]+$/.test(code))) {
    errors.childLinkCode = 'Masukkan kode undangan/penghubung anak yang valid (contoh: SKA-BIMA-04).';
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

/**
 * Validasi formulir registrasi khusus GURU / ADMIN (nama, email, password, kode sekolah / undangan administrator).
 */
export function validateTeacherRegistration(input: TeacherRegisterInput): ValidationResult {
  const errors: Record<string, string> = {};
  const trimmedName = input.fullName.trim();

  if (!trimmedName || trimmedName.length < 2) {
    errors.fullName = 'Nama lengkap minimal 2 karakter.';
  } else if (trimmedName.length > 80) {
    errors.fullName = 'Nama lengkap maksimal 80 karakter.';
  }

  const email = input.email.trim();
  if (!email) {
    errors.email = 'Email wajib diisi.';
  } else if (email.length > 160 || !EMAIL_PATTERN.test(email)) {
    errors.email = 'Format email belum sesuai.';
  }

  if (!input.password || input.password.length < 8) {
    errors.password = 'Kata sandi minimal 8 karakter agar akun aman.';
  }

  const schoolCode = input.schoolInviteCode.trim().toUpperCase();
  if (!schoolCode || schoolCode.length < 4 || schoolCode.length > 32 || !/^[A-Z0-9-]+$/.test(schoolCode)) {
    errors.schoolInviteCode = 'Masukkan kode sekolah atau kode undangan administrator.';
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

/**
 * Validasi email permintaan reset kata sandi.
 */
export function validatePasswordResetEmail(email: string): ValidationResult {
  const errors: Record<string, string> = {};
  if (!email.trim()) {
    errors.email = 'Masukkan alamat email akun yang terdaftar.';
  } else if (!EMAIL_PATTERN.test(email.trim())) {
    errors.email = 'Format email belum sesuai.';
  }
  return { valid: Object.keys(errors).length === 0, errors };
}

/**
 * Validasi pembaruan kata sandi baru saat recovery.
 */
export function validateNewPassword(password: string, confirmPassword: string): ValidationResult {
  const errors: Record<string, string> = {};
  if (!password || password.length < 8) {
    errors.password = 'Kata sandi baru minimal 8 karakter.';
  }
  if (password !== confirmPassword) {
    errors.confirmPassword = 'Konfirmasi kata sandi tidak sama.';
  }
  return { valid: Object.keys(errors).length === 0, errors };
}

/**
 * Menerjemahkan pesan error teknis Firebase Auth ke Bahasa Indonesia yang ramah anak & orang tua.
 */
export function translateAuthError(rawMessage: string): string {
  const msg = rawMessage.toLowerCase();
  if (
    msg.includes('auth/invalid-credential') ||
    msg.includes('auth/wrong-password') ||
    msg.includes('auth/user-not-found') ||
    msg.includes('invalid login credentials') ||
    msg.includes('invalid_credentials')
  ) {
    return 'Alamat email belum terdaftar. Mohon periksa kembali penulisan email Anda, atau silakan Daftar terlebih dahulu.';
  }
  if (
    msg.includes('missing or insufficient permissions') ||
    msg.includes('permission-denied') ||
    msg.includes('"operationtype"')
  ) {
    return 'Tidak dapat mengakses akun saat ini karena izin belum sesuai atau email belum terverifikasi. Silakan verifikasi email Anda atau coba masuk kembali.';
  }
  if (msg.includes('auth/email-already-in-use') || msg.includes('already registered')) {
    return 'Email ini sudah terdaftar di Smart Kids Academy. Silakan masuk menggunakan akunmu.';
  }
  if (msg.includes('auth/weak-password') || msg.includes('password should be at least')) {
    return 'Kata sandi terlalu pendek. Gunakan minimal 8 karakter.';
  }
  if (msg.includes('auth/invalid-email')) {
    return 'Format email belum valid. Silakan periksa kembali.';
  }
  if (msg.includes('auth/operation-not-allowed')) {
    return 'Metode masuk Email & Kata Sandi belum diaktifkan di Firebase Console. Aktifkan di Firebase Console -> Authentication -> Sign-in method -> Email/Password, atau gunakan tombol Masuk dengan Google.';
  }
  if (msg.includes('auth/popup-closed-by-user')) {
    return 'Jendela masuk Google ditutup sebelum selesai. Silakan coba klik kembali.';
  }
  if (msg.includes('auth/popup-blocked')) {
    return 'Popup browser diblokir. Izinkan popup untuk situs ini agar dapat masuk dengan Google.';
  }
  if (msg.includes('auth/too-many-requests') || msg.includes('rate limit') || msg.includes('too many requests')) {
    return 'Terlalu banyak percobaan dalam waktu singkat. Mohon tunggu sebentar lalu coba lagi.';
  }
  if (msg.includes('email not confirmed')) {
    return 'Email belum diverifikasi. Silakan periksa kotak masuk emailmu terlebih dahulu.';
  }
  if (msg.includes('auth/network-request-failed') || msg.includes('network') || msg.includes('fetch')) {
    return 'Koneksi sedang terganggu. Periksa jaringan internet lalu coba lagi.';
  }
  return 'Terjadi kendala saat memproses akun. Silakan coba beberapa saat lagi.';
}

/**
 * Membuat kode penghubung unik untuk siswa baru agar bisa ditautkan oleh orang tua.
 */
export function generateStudentLinkCode(username: string, grade: number): string {
  const cleanPrefix = username
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, 4)
    .padEnd(3, 'X');
  const suffix = Math.floor(10 + Math.random() * 89);
  return `SKA-${cleanPrefix}-${grade}${suffix}`;
}
