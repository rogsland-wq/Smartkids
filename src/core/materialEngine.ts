import type {
  GroupedChapterMaterials,
  LearningMaterialInput,
  LearningMaterialRecord,
  UserRole,
} from '../types/app';
import type { ValidationResult } from './learningEngine';

export const STAGE5_SUBJECT_IDS = [
  'matematika',
  'bahasa-indonesia',
  'bahasa-inggris',
  'ipas',
  'ppkn',
  'pendidikan-agama',
  'seni-budaya',
  'tambahan',
] as const;

export const ALLOWED_SUBJECT_SET = new Set<string>(STAGE5_SUBJECT_IDS);

const SAFE_HTTPS_URL = /^https:\/\/[a-zA-Z0-9._~:/?#[\]@!$&'()*+,;=%-]+$/;
const CLASS_CODE_PATTERN = /^[1-6][A-D]$/;

export interface MaterialAccessContext {
  role: UserRole;
  grade?: number;
  classCode?: string;
  assignedClasses?: string[];
  userId?: string;
}

/**
 * Mengekstrak daftar jenjang kelas (1–6) yang diampu guru berdasarkan assignedClasses (mis. ['3A', '4B'] -> [3, 4]).
 */
export function extractAllowedGradesFromClasses(assignedClasses?: string[]): number[] {
  if (!assignedClasses || assignedClasses.length === 0) return [];
  const grades = new Set<number>();
  for (const rawCode of assignedClasses) {
    const match = /^([1-6])/.exec(rawCode.trim().toUpperCase());
    if (match) {
      grades.add(Number(match[1]));
    }
  }
  return Array.from(grades).sort((a, b) => a - b);
}

/**
 * Membangun accessKeys deterministik yang selaras 100% dengan firestore.rules isValidAccessKeys().
 */
export function buildAccessKeys(
  grade: number,
  published: boolean,
  allowedClassCodes: string[]
): string[] {
  const safeGrade = Math.max(1, Math.min(6, Math.round(grade)));
  if (!published) {
    return [`DRAFT_G${safeGrade}`];
  }
  const normalizedClasses = Array.from(
    new Set(
      allowedClassCodes
        .map((c) => c.trim().toUpperCase())
        .filter((c) => CLASS_CODE_PATTERN.test(c) && Number(c[0]) === safeGrade)
    )
  ).slice(0, 12);

  if (normalizedClasses.length === 0) {
    return [`PUB_G${safeGrade}_ALL`];
  }
  return normalizedClasses.map((code) => `PUB_G${safeGrade}_${code}`);
}

/**
 * Memeriksa apakah pengguna (Guru / Admin) berhak menambah, mengedit, menghapus, atau mempublikasikan materi pada jenjang kelas tertentu.
 */
export function canManageMaterial(
  role: UserRole,
  targetGrade: number,
  assignedClasses?: string[]
): boolean {
  if (role === 'admin') return targetGrade >= 1 && targetGrade <= 6;
  if (role === 'teacher') {
    const allowedGrades = extractAllowedGradesFromClasses(assignedClasses);
    return allowedGrades.includes(targetGrade);
  }
  return false;
}

/**
 * Menyaring materi pembelajaran secara ketat sesuai peran, jenjang kelas, kelas siswa, dan status publikasi.
 * Siswa HANYA dapat melihat materi yang sudah dipublikasikan, sesuai kelasnya, dan sesuai akses kelasnya.
 */
export function filterMaterialsForUser(
  materials: LearningMaterialRecord[],
  ctx: MaterialAccessContext
): LearningMaterialRecord[] {
  if (ctx.role === 'admin') {
    return [...materials];
  }

  if (ctx.role === 'teacher') {
    const allowedGrades = new Set(extractAllowedGradesFromClasses(ctx.assignedClasses));
    return materials.filter((m) => allowedGrades.has(m.grade));
  }

  if (ctx.role === 'parent') {
    return materials.filter((m) => m.published);
  }

  // Peran Siswa: wajib published == true, grade cocok, dan allowedClassCodes kosong atau memuat classCode siswa
  const studentGrade = typeof ctx.grade === 'number' ? ctx.grade : 0;
  const studentClass = (ctx.classCode ?? '').trim().toUpperCase();

  return materials.filter((m) => {
    if (!m.published) return false;
    if (m.grade !== studentGrade) return false;
    if (!m.allowedClassCodes || m.allowedClassCodes.length === 0) return true;
    return m.allowedClassCodes.some((c) => c.trim().toUpperCase() === studentClass);
  });
}

/**
 * Mengelompokkan daftar materi terurut menjadi struktur Bab (Chapter) -> Submateri (Subchapter).
 */
export function groupMaterialsByChapter(
  materials: LearningMaterialRecord[]
): GroupedChapterMaterials[] {
  const sorted = [...materials].sort((a, b) => {
    if (a.chapterNumber !== b.chapterNumber) return a.chapterNumber - b.chapterNumber;
    if (a.subchapterOrder !== b.subchapterOrder) return a.subchapterOrder - b.subchapterOrder;
    return a.title.localeCompare(b.title);
  });

  const groups = new Map<number, GroupedChapterMaterials>();
  for (const item of sorted) {
    const existing = groups.get(item.chapterNumber);
    if (existing) {
      existing.subchapters.push(item);
    } else {
      groups.set(item.chapterNumber, {
        chapterNumber: item.chapterNumber,
        chapterTitle: item.chapterTitle,
        subchapters: [item],
      });
    }
  }

  return Array.from(groups.values()).sort((a, b) => a.chapterNumber - b.chapterNumber);
}

/**
 * Mengubah URL YouTube HTTPS yang aman menjadi URL embed privacy-enhanced (`youtube-nocookie.com`).
 * Mengembalikan `null` jika URL bukan YouTube atau tidak aman.
 */
export function toSafeYoutubeEmbedUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed || !SAFE_HTTPS_URL.test(trimmed)) return null;

  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    let videoId = '';

    if (host === 'youtu.be') {
      videoId = parsed.pathname.replace(/^\//, '').split('/')[0] ?? '';
    } else if (
      host === 'www.youtube.com' ||
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'www.youtube-nocookie.com'
    ) {
      if (parsed.pathname === '/watch') {
        videoId = parsed.searchParams.get('v') ?? '';
      } else if (parsed.pathname.startsWith('/embed/')) {
        videoId = parsed.pathname.replace('/embed/', '').split('/')[0] ?? '';
      } else if (parsed.pathname.startsWith('/shorts/')) {
        videoId = parsed.pathname.replace('/shorts/', '').split('/')[0] ?? '';
      }
    }

    if (/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
      return `https://www.youtube-nocookie.com/embed/${videoId}?rel=0`;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Validasi input materi pembelajaran agar sesuai 100% dengan firebase-blueprint.json & firestore.rules.
 */
export function validateLearningMaterialInput(input: LearningMaterialInput): ValidationResult {
  const errors: Record<string, string> = {};

  if (!ALLOWED_SUBJECT_SET.has(input.subjectId)) {
    errors.subjectId = 'Pilih salah satu dari 8 mata pelajaran resmi SD.';
  }

  if (!Number.isInteger(input.grade) || input.grade < 1 || input.grade > 6) {
    errors.grade = 'Jenjang kelas harus antara Kelas 1 sampai Kelas 6.';
  }

  if (!Number.isInteger(input.chapterNumber) || input.chapterNumber < 1 || input.chapterNumber > 20) {
    errors.chapterNumber = 'Nomor bab harus antara 1 sampai 20.';
  }

  if (input.chapterTitle.trim().length < 2 || input.chapterTitle.trim().length > 120) {
    errors.chapterTitle = 'Nama bab wajib diisi (2–120 karakter).';
  }

  if (!Number.isInteger(input.subchapterOrder) || input.subchapterOrder < 1 || input.subchapterOrder > 30) {
    errors.subchapterOrder = 'Urutan submateri harus antara 1 sampai 30.';
  }

  if (input.subchapterTitle.trim().length < 2 || input.subchapterTitle.trim().length > 120) {
    errors.subchapterTitle = 'Nama submateri wajib diisi (2–120 karakter).';
  }

  if (input.title.trim().length < 3 || input.title.trim().length > 140) {
    errors.title = 'Judul materi minimal 3 karakter (maks. 140).';
  }

  if (input.explanation.trim().length < 10 || input.explanation.trim().length > 2000) {
    errors.explanation = 'Penjelasan materi minimal 10 karakter (maks. 2000).';
  }

  if (input.exampleQuestion.trim().length < 4 || input.exampleQuestion.trim().length > 400) {
    errors.exampleQuestion = 'Contoh soal wajib diisi minimal 4 karakter.';
  }

  const validSteps = input.exampleSteps.map((s) => s.trim()).filter(Boolean);
  if (validSteps.length < 1 || validSteps.length > 8) {
    errors.exampleSteps = 'Isi minimal 1 langkah penyelesaian contoh soal (maks. 8).';
  }

  if (input.exampleAnswer.trim().length < 1 || input.exampleAnswer.trim().length > 240) {
    errors.exampleAnswer = 'Jawaban contoh soal wajib diisi.';
  }

  const trimmedVideo = input.videoUrl.trim();
  if (trimmedVideo !== '') {
    if (trimmedVideo.length < 10 || trimmedVideo.length > 300 || !SAFE_HTTPS_URL.test(trimmedVideo)) {
      errors.videoUrl = 'Tautan video harus diawali https:// yang valid (atau kosongkan jika tidak ada).';
    }
  }

  const validSummary = input.summaryPoints.map((s) => s.trim()).filter(Boolean);
  if (validSummary.length < 1 || validSummary.length > 8) {
    errors.summaryPoints = 'Isi minimal 1 poin ringkasan materi (maks. 8).';
  }

  if (input.practicePrompt.trim().length < 4 || input.practicePrompt.trim().length > 400) {
    errors.practicePrompt = 'Pertanyaan latihan pemahaman wajib diisi minimal 4 karakter.';
  }

  const validOptions = input.practiceOptions.map((o) => o.trim()).filter(Boolean);
  if (validOptions.length < 2 || validOptions.length > 6) {
    errors.practiceOptions = 'Latihan pemahaman membutuhkan 2 hingga 6 pilihan jawaban.';
  }

  if (
    !Number.isInteger(input.practiceCorrectIndex) ||
    input.practiceCorrectIndex < 0 ||
    input.practiceCorrectIndex >= validOptions.length
  ) {
    errors.practiceCorrectIndex = 'Pilih indeks jawaban benar yang sesuai daftar pilihan.';
  }

  if (input.practiceFeedbackCorrect.trim().length < 4 || input.practiceFeedbackCorrect.trim().length > 280) {
    errors.practiceFeedbackCorrect = 'Umpan balik jawaban benar minimal 4 karakter.';
  }

  if (input.practiceFeedbackRetry.trim().length < 4 || input.practiceFeedbackRetry.trim().length > 280) {
    errors.practiceFeedbackRetry = 'Umpan balik coba lagi minimal 4 karakter.';
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

/**
 * Membuat ID dokumen Firestore yang aman (`^[a-zA-Z0-9_-]+$`) untuk materi baru.
 */
export function generateMaterialId(subjectId: string, grade: number, subchapterTitle: string): string {
  const slug = subchapterTitle
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 28) || 'materi';
  const rand = Math.random().toString(36).slice(2, 6);
  return `mat-${subjectId.slice(0, 12)}-g${grade}-${slug}-${rand}`.slice(0, 120);
}

/**
 * Menggabungkan katalog kurikulum dasar dengan dokumen live Cloud Firestore.
 * Dokumen Cloud menimpa katalog dasar jika `materialId` sama, dan materi baru di Cloud ditambahkan.
 */
export function mergeCloudAndCatalogMaterials(
  catalog: LearningMaterialRecord[],
  cloudMaterials: LearningMaterialRecord[],
  deletedIds?: ReadonlySet<string>
): LearningMaterialRecord[] {
  const merged = new Map<string, LearningMaterialRecord>();

  for (const item of catalog) {
    if (deletedIds?.has(item.materialId)) continue;
    merged.set(item.materialId, item);
  }

  for (const cloudItem of cloudMaterials) {
    if (deletedIds?.has(cloudItem.materialId)) continue;
    merged.set(cloudItem.materialId, { ...cloudItem, source: 'cloud' });
  }

  return Array.from(merged.values());
}
