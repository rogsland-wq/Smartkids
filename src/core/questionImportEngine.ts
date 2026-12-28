import type {
  AssessmentAnswerKey,
  AssessmentDifficulty,
  AssessmentQuestionInput,
  AssessmentQuestionRecord,
  AssessmentQuestionType,
  EssayRubricItem,
  QuestionImportDraft,
  SupportedUploadFormat,
} from '../types/app';
import { validateAssessmentQuestionInput } from './assessmentEngine';

export const SUPPORTED_UPLOAD_FORMATS: SupportedUploadFormat[] = [
  'pdf',
  'docx',
  'doc',
  'xlsx',
  'pptx',
  'jpg',
  'png',
  'webp',
];

export const MAX_DOCUMENT_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB
export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export const OFFICIAL_SUBJECT_IDS = [
  'matematika',
  'bahasa-indonesia',
  'bahasa-inggris',
  'ipas',
  'ppkn',
  'pendidikan-agama',
  'seni-budaya',
  'tambahan',
] as const;

const IMAGE_TOKEN_CAPTURE_RE = /\[\[SKA_IMG_([a-zA-Z0-9_-]+)\]\]/g;

export function makeImageToken(tokenId: string): string {
  return `[[SKA_IMG_${tokenId}]]`;
}

export function extractImageTokens(text: string): string[] {
  const tokens: string[] = [];
  if (!text) return tokens;
  IMAGE_TOKEN_CAPTURE_RE.lastIndex = 0;
  let match: RegExpExecArray | null = IMAGE_TOKEN_CAPTURE_RE.exec(text);
  while (match !== null) {
    if (match[1]) tokens.push(match[1]);
    match = IMAGE_TOKEN_CAPTURE_RE.exec(text);
  }
  return tokens;
}

export function stripImageTokens(text: string): string {
  if (!text) return '';
  return text
    .replace(IMAGE_TOKEN_CAPTURE_RE, ' ')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function decodeHtmlEntitiesBasic(text: string): string {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

/**
 * Mengonversi HTML (mis. hasil mammoth.convertToHtml dari DOCX) menjadi teks baris terstruktur
 * sambil mempertahankan posisi marker [[SKA_IMG_...]] tepat pada baris tempat gambar berada.
 */
export function htmlWithMarkersToText(html: string): string {
  if (!html) return '';
  const withImgTokens = html.replace(
    /<img\b[^>]*\bsrc=["']([^"']*)["'][^>]*\/?>/gi,
    (_, src: string) => {
      const tokens = extractImageTokens(src);
      if (tokens.length === 0) return '\n';
      return `\n${tokens.map((t) => makeImageToken(t)).join('\n')}\n`;
    }
  );

  const withBreaks = withImgTokens
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(?:p|div|li|tr|h[1-6]|blockquote)>/gi, '\n')
    .replace(/<\/(?:td|th)>/gi, ' ')
    .replace(/<[^>]+>/g, '');

  return decodeHtmlEntitiesBasic(withBreaks)
    .replace(/\r\n/g, '\n')
    .replace(/\u00A0/g, ' ')
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter((line, idx, arr) => line.length > 0 || (idx > 0 && arr[idx - 1].length > 0))
    .join('\n')
    .trim();
}

function textMentionsAboveImage(text: string): boolean {
  return /\b(gambar|diagram|grafik|ilustrasi|foto|bangun|peta|tabel)\s+(di\s*atas|tersebut)\b|\bdi\s*atas\b/i.test(
    text
  );
}

function textMentionsVisual(text: string): boolean {
  return /\b(gambar|diagram|grafik|ilustrasi|foto|bangun|peta|tabel|perhatikan|amati)\b/i.test(
    text
  );
}

export function detectUploadFormat(fileName: string): SupportedUploadFormat | null {
  const lower = fileName.trim().toLowerCase();
  if (lower.endsWith('.pdf')) return 'pdf';
  if (lower.endsWith('.docx')) return 'docx';
  if (lower.endsWith('.doc')) return 'doc';
  if (lower.endsWith('.xlsx')) return 'xlsx';
  if (lower.endsWith('.pptx')) return 'pptx';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'jpg';
  if (lower.endsWith('.png')) return 'png';
  if (lower.endsWith('.webp')) return 'webp';
  return null;
}

export function validateMagicBytes(bytes: Uint8Array, format: SupportedUploadFormat): boolean {
  if (bytes.length < 4) return false;
  switch (format) {
    case 'pdf':
      return bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46; // %PDF
    case 'docx':
    case 'xlsx':
    case 'pptx':
      return bytes[0] === 0x50 && bytes[1] === 0x4b && (bytes[2] === 0x03 || bytes[2] === 0x05); // PK..
    case 'doc': {
      const isOle2 =
        bytes.length >= 8 &&
        bytes[0] === 0xd0 &&
        bytes[1] === 0xcf &&
        bytes[2] === 0x11 &&
        bytes[3] === 0xe0;
      const isRtf =
        bytes.length >= 5 &&
        bytes[0] === 0x7b &&
        bytes[1] === 0x5c &&
        bytes[2] === 0x72 &&
        bytes[3] === 0x74 &&
        bytes[4] === 0x66; // {\rtf
      const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b && (bytes[2] === 0x03 || bytes[2] === 0x05);
      return isOle2 || isRtf || isZip;
    }
    case 'png':
      return bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
    case 'jpg':
      return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    case 'webp':
      return (
        bytes.length >= 12 &&
        bytes[0] === 0x52 &&
        bytes[1] === 0x49 &&
        bytes[2] === 0x46 &&
        bytes[3] === 0x46 &&
        bytes[8] === 0x57 &&
        bytes[9] === 0x45 &&
        bytes[10] === 0x42 &&
        bytes[11] === 0x50
      ); // RIFF....WEBP
    default:
      return false;
  }
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function validateUploadFileMetadata(
  file: { name: string; size: number },
  mode: 'document' | 'image'
): { valid: boolean; format?: SupportedUploadFormat; error?: string } {
  const format = detectUploadFormat(file.name);
  if (mode === 'image') {
    if (format !== 'jpg' && format !== 'png' && format !== 'webp') {
      return {
        valid: false,
        error: 'Gambar soal hanya mendukung format JPG, JPEG, PNG, atau WEBP.',
      };
    }
    if (file.size <= 0) {
      return { valid: false, error: 'File gambar kosong atau tidak dapat dibaca.' };
    }
    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      return {
        valid: false,
        error: `Ukuran gambar (${formatFileSize(file.size)}) melebihi batas maksimal 5 MB.`,
      };
    }
    return { valid: true, format };
  }

  if (!format) {
    return {
      valid: false,
      error:
        'Format file tidak didukung. Gunakan PDF, DOCX, DOC, XLSX, PPTX, JPG, PNG, atau WEBP.',
    };
  }
  if (file.size <= 0) {
    return { valid: false, error: 'File dokumen kosong (0 byte).' };
  }
  if (file.size > MAX_DOCUMENT_SIZE_BYTES) {
    return {
      valid: false,
      error: `Ukuran file (${formatFileSize(file.size)}) melebihi batas maksimal 15 MB.`,
    };
  }
  return { valid: true, format };
}

export function normalizeSubjectId(raw: unknown, fallback: string): string {
  const s = String(raw ?? '').trim().toLowerCase();
  if ((OFFICIAL_SUBJECT_IDS as readonly string[]).includes(s)) return s;
  if (s.includes('mat')) return 'matematika';
  if (s.includes('indo')) return 'bahasa-indonesia';
  if (s.includes('inggris') || s.includes('eng')) return 'bahasa-inggris';
  if (s.includes('ipa') || s.includes('ips') || s.includes('sains')) return 'ipas';
  if (s.includes('ppkn') || s.includes('pancasila') || s.includes('pkn')) return 'ppkn';
  if (s.includes('agama') || s.includes('pai') || s.includes('budi')) return 'pendidikan-agama';
  if (s.includes('seni') || s.includes('sbdp')) return 'seni-budaya';
  if (s.includes('tambahan') || s.includes('umum') || s.includes('pjok')) return 'tambahan';
  return (OFFICIAL_SUBJECT_IDS as readonly string[]).includes(fallback) ? fallback : 'matematika';
}

export function buildDefaultEssayRubric(weight: number): EssayRubricItem[] {
  const safeWeight = Math.max(5, Math.min(100, Math.round(weight || 20)));
  const konsep = Math.max(2, Math.round(safeWeight * 0.6));
  const kejelasan = Math.max(1, safeWeight - konsep);
  return [
    {
      id: 'konsep',
      criterion: 'Ketepatan Konsep',
      maxPoints: konsep,
      description: 'Jawaban memuat inti konsep yang benar sesuai materi pelajaran.',
    },
    {
      id: 'penjelasan',
      criterion: 'Kejelasan Uraian',
      maxPoints: kejelasan,
      description: 'Penjelasan runtut, mudah dipahami, dan sesuai pertanyaan.',
    },
  ];
}

export function normalizeQuestionFingerprint(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenJaccardSimilarity(a: string, b: string): number {
  const setA = new Set(a.split(' ').filter((w) => w.length >= 2));
  const setB = new Set(b.split(' ').filter((w) => w.length >= 2));
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersect = 0;
  for (const w of setA) {
    if (setB.has(w)) intersect += 1;
  }
  const union = setA.size + setB.size - intersect;
  return union > 0 ? intersect / union : 0;
}

export function checkQuestionDuplicate(
  candidateQuestion: string,
  existingQuestions: Pick<AssessmentQuestionRecord, 'questionId' | 'question' | 'subjectId' | 'grade'>[],
  ignoreQuestionId?: string
): { isDuplicate: boolean; duplicateOfId?: string; reason?: string } {
  const norm = normalizeQuestionFingerprint(candidateQuestion);
  if (norm.length < 8) return { isDuplicate: false };

  for (const existing of existingQuestions) {
    if (ignoreQuestionId && existing.questionId === ignoreQuestionId) continue;
    const existingNorm = normalizeQuestionFingerprint(existing.question);
    if (!existingNorm) continue;
    if (existingNorm === norm) {
      return {
        isDuplicate: true,
        duplicateOfId: existing.questionId,
        reason: `Identik dengan soal di Bank Soal (Kelas ${existing.grade}).`,
      };
    }
    const sim = tokenJaccardSimilarity(norm, existingNorm);
    if (sim >= 0.85) {
      return {
        isDuplicate: true,
        duplicateOfId: existing.questionId,
        reason: `Sangat mirip (${Math.round(sim * 100)}%) dengan soal yang sudah ada di Bank Soal.`,
      };
    }
  }
  return { isDuplicate: false };
}

export function attachDuplicateChecks(
  drafts: QuestionImportDraft[],
  existingQuestions: AssessmentQuestionRecord[]
): QuestionImportDraft[] {
  const seenInBatch: { draftId: string; norm: string }[] = [];

  return drafts.map((draft) => {
    const bankDup = checkQuestionDuplicate(draft.question, existingQuestions);
    if (bankDup.isDuplicate) {
      return {
        ...draft,
        duplicateOfId: bankDup.duplicateOfId,
        duplicateReason: bankDup.reason,
      };
    }

    const norm = normalizeQuestionFingerprint(draft.question);
    let batchDupReason: string | undefined;
    let batchDupId: string | undefined;

    if (norm.length >= 8) {
      for (const prev of seenInBatch) {
        if (prev.norm === norm || tokenJaccardSimilarity(norm, prev.norm) >= 0.88) {
          batchDupId = prev.draftId;
          batchDupReason = 'Duplikat dengan draf soal lain di dalam file yang sama.';
          break;
        }
      }
      seenInBatch.push({ draftId: draft.draftId, norm });
    }

    return {
      ...draft,
      duplicateOfId: batchDupId,
      duplicateReason: batchDupReason,
    };
  });
}

export function hasValidAnswerKeyForDraft(draft: AssessmentQuestionInput): boolean {
  const k = draft.answerKey;
  if (!k) return false;
  switch (draft.type) {
    case 'multiple-choice':
    case 'image-based':
    case 'story-problem':
      return (
        typeof k.correctIndex === 'number' &&
        k.correctIndex >= 0 &&
        k.correctIndex < draft.options.length
      );
    case 'complex-multiple-choice':
      return (
        Array.isArray(k.correctIndices) &&
        k.correctIndices.length > 0 &&
        k.correctIndices.every((idx) => idx >= 0 && idx < draft.options.length)
      );
    case 'true-false':
      return typeof k.correctBoolean === 'boolean';
    case 'short-answer':
      return (
        Array.isArray(k.acceptedAnswers) &&
        k.acceptedAnswers.some((ans) => ans.trim().length > 0)
      );
    case 'matching':
      return (
        Boolean(k.matchingMap) &&
        Object.keys(k.matchingMap ?? {}).length >= 2 &&
        Object.values(k.matchingMap ?? {}).every((v) => v.trim().length > 0)
      );
    case 'essay':
      return (
        (typeof k.sampleEssayAnswer === 'string' && k.sampleEssayAnswer.trim().length >= 3) ||
        (Array.isArray(k.essayKeywords) && k.essayKeywords.some((kw) => kw.trim().length > 0))
      );
    default:
      return false;
  }
}

export function draftToQuestionInput(draft: QuestionImportDraft): AssessmentQuestionInput {
  const cleanOptions = draft.options.map((o) => o.trim()).filter(Boolean).slice(0, 6);
  const cleanExplanation =
    draft.explanation.trim().length >= 4
      ? draft.explanation.trim()
      : 'Sesuai kunci jawaban.';

  return {
    subjectId: normalizeSubjectId(draft.subjectId, 'matematika'),
    grade: Math.max(1, Math.min(6, Math.round(Number(draft.grade) || 4))),
    chapterTitle: (draft.chapterTitle || 'Bab 1: Materi Utama').trim().slice(0, 120),
    subchapterTitle: (draft.subchapterTitle || 'Submateri Inti').trim().slice(0, 120),
    type: draft.type,
    difficulty: draft.difficulty,
    weight: Math.max(1, Math.min(100, Math.round(Number(draft.weight) || 10))),
    question: draft.question.trim().slice(0, 800),
    storyContext: (draft.storyContext || '').trim().slice(0, 1200),
    imageKey: (draft.imageKey || '').trim().slice(0, 800),
    options:
      draft.type === 'multiple-choice' ||
      draft.type === 'complex-multiple-choice' ||
      draft.type === 'image-based' ||
      draft.type === 'story-problem'
        ? cleanOptions
        : [],
    matchingLeft: draft.type === 'matching' ? draft.matchingLeft.map((s) => s.trim()).filter(Boolean) : [],
    matchingRight: draft.type === 'matching' ? draft.matchingRight.map((s) => s.trim()).filter(Boolean) : [],
    answerKey: draft.answerKey,
    essayRubric:
      draft.type === 'essay'
        ? draft.essayRubric && draft.essayRubric.length > 0
          ? draft.essayRubric
          : buildDefaultEssayRubric(draft.weight)
        : undefined,
    explanation: cleanExplanation.slice(0, 1000),
    published: draft.published,
    ...(draft.imageSource ? { imageSource: draft.imageSource } : {}),
    ...(draft.imageMatchStatus ? { imageMatchStatus: draft.imageMatchStatus } : {}),
    ...(typeof draft.imageConfidence === 'number' && Number.isFinite(draft.imageConfidence)
      ? { imageConfidence: Math.max(0, Math.min(1, draft.imageConfidence)) }
      : {}),
    ...(draft.imageMatchReason ? { imageMatchReason: draft.imageMatchReason.slice(0, 320) } : {}),
  };
}

export interface AiVisualCropBox {
  pageNumber: number;
  box2d: [number, number, number, number];
  label: string;
}

export interface AiAnalyzedQuestionPayload {
  questionNumber?: number;
  sourcePageNumber?: number;
  questionText?: string;
  storyContext?: string;
  type?: string;
  difficulty?: string;
  options?: string[];
  correctAnswerLetters?: string[];
  correctBoolean?: boolean | null;
  acceptedAnswers?: string[];
  explanation?: string;
  matchedImageTokens?: string[];
  visualCropBoxes?: AiVisualCropBox[];
  imageConfidence?: number;
  imageMatchStatus?: string;
  imageMatchReason?: string;
}

export function computePaddedCropRect(
  box2d: readonly number[],
  imageWidth: number,
  imageHeight: number,
  padRatio = 0.025
): { sx: number; sy: number; sw: number; sh: number } | null {
  if (!Array.isArray(box2d) || box2d.length !== 4) return null;
  const [yminRaw, xminRaw, ymaxRaw, xmaxRaw] = box2d.map((n) => Number(n));
  if (
    !Number.isFinite(yminRaw) ||
    !Number.isFinite(xminRaw) ||
    !Number.isFinite(ymaxRaw) ||
    !Number.isFinite(xmaxRaw) ||
    imageWidth < 16 ||
    imageHeight < 16
  ) {
    return null;
  }

  const ymin = Math.max(0, Math.min(1000, Math.min(yminRaw, ymaxRaw)));
  const ymax = Math.max(0, Math.min(1000, Math.max(yminRaw, ymaxRaw)));
  const xmin = Math.max(0, Math.min(1000, Math.min(xminRaw, xmaxRaw)));
  const xmax = Math.max(0, Math.min(1000, Math.max(xminRaw, xmaxRaw)));

  const boxW = xmax - xmin;
  const boxH = ymax - ymin;
  if (boxW < 25 || boxH < 25) return null;

  const padX = boxW * padRatio;
  const padY = boxH * padRatio;

  const pxMin = Math.max(0, Math.floor(((xmin - padX) / 1000) * imageWidth));
  const pyMin = Math.max(0, Math.floor(((ymin - padY) / 1000) * imageHeight));
  const pxMax = Math.min(imageWidth, Math.ceil(((xmax + padX) / 1000) * imageWidth));
  const pyMax = Math.min(imageHeight, Math.ceil(((ymax + padY) / 1000) * imageHeight));

  const sw = pxMax - pxMin;
  const sh = pyMax - pyMin;
  if (sw < 24 || sh < 24) return null;

  return { sx: pxMin, sy: pyMin, sw, sh };
}

export function convertAiQuestionsToDrafts(
  aiQuestions: AiAnalyzedQuestionPayload[],
  defaults: {
    subjectId: string;
    grade: number;
    chapterTitle: string;
    sourceFileId?: string;
    sourceFileName?: string;
  }
): {
  drafts: QuestionImportDraft[];
  cropRequests: Array<{ draftIdx: number; crop: AiVisualCropBox }>;
} {
  const validTypes: AssessmentQuestionType[] = [
    'multiple-choice',
    'complex-multiple-choice',
    'true-false',
    'short-answer',
    'matching',
    'essay',
    'image-based',
    'story-problem',
  ];
  const baseTs = Date.now();
  const drafts: QuestionImportDraft[] = [];
  const cropRequests: Array<{ draftIdx: number; crop: AiVisualCropBox }> = [];

  aiQuestions.forEach((raw, idx) => {
    const cleanQuestion = stripImageTokens(String(raw.questionText || '')).trim();
    if (cleanQuestion.length < 3) return;

    const rawType = String(raw.type || '').trim() as AssessmentQuestionType;
    const type: AssessmentQuestionType = validTypes.includes(rawType)
      ? rawType
      : Array.isArray(raw.options) && raw.options.length >= 2
      ? 'multiple-choice'
      : 'essay';

    const difficulty: AssessmentDifficulty =
      raw.difficulty === 'mudah' || raw.difficulty === 'sedang' || raw.difficulty === 'sulit'
        ? raw.difficulty
        : 'sedang';

    const options = Array.isArray(raw.options)
      ? raw.options.map((o) => stripImageTokens(String(o || '')).trim()).filter(Boolean).slice(0, 6)
      : [];

    const needsOptions =
      type === 'multiple-choice' ||
      type === 'complex-multiple-choice' ||
      type === 'image-based' ||
      type === 'story-problem';

    const answerKey: AssessmentAnswerKey = {};
    let hasAnswerKey = false;
    const letters = Array.isArray(raw.correctAnswerLetters)
      ? raw.correctAnswerLetters.map((c) => String(c || '').trim().toUpperCase()).filter(Boolean)
      : [];

    if (type === 'multiple-choice' || type === 'image-based' || type === 'story-problem') {
      const letterIdx = letters[0] ? ['A', 'B', 'C', 'D', 'E', 'F'].indexOf(letters[0].charAt(0)) : -1;
      if (letterIdx >= 0 && letterIdx < options.length) {
        answerKey.correctIndex = letterIdx;
        hasAnswerKey = true;
      }
    } else if (type === 'complex-multiple-choice') {
      const idxs = Array.from(
        new Set(
          letters
            .map((l) => ['A', 'B', 'C', 'D', 'E', 'F'].indexOf(l.charAt(0)))
            .filter((i) => i >= 0 && i < options.length)
        )
      ).sort((a, b) => a - b);
      if (idxs.length > 0) {
        answerKey.correctIndices = idxs;
        hasAnswerKey = true;
      }
    } else if (type === 'true-false') {
      if (raw.correctBoolean === true || raw.correctBoolean === false) {
        answerKey.correctBoolean = raw.correctBoolean;
        hasAnswerKey = true;
      }
    } else if (type === 'short-answer') {
      const accepted = Array.isArray(raw.acceptedAnswers)
        ? raw.acceptedAnswers.map((a) => String(a || '').trim()).filter(Boolean).slice(0, 6)
        : [];
      if (accepted.length > 0) {
        answerKey.acceptedAnswers = accepted;
        hasAnswerKey = true;
      }
    } else if (type === 'essay') {
      const accepted = Array.isArray(raw.acceptedAnswers)
        ? raw.acceptedAnswers.map((a) => String(a || '').trim()).filter(Boolean).slice(0, 6)
        : [];
      if (accepted.length > 0) {
        answerKey.essayKeywords = accepted;
        answerKey.sampleEssayAnswer = accepted.join(', ');
        hasAnswerKey = true;
      }
    }

    const matchedTokens = Array.isArray(raw.matchedImageTokens)
      ? Array.from(
          new Set(
            raw.matchedImageTokens
              .map((t) => String(t || '').trim())
              .filter((t) => /^[a-zA-Z0-9_-]{2,64}$/.test(t))
          )
        )
      : [];

    const crops = Array.isArray(raw.visualCropBoxes)
      ? raw.visualCropBoxes.filter(
          (c) =>
            c &&
            typeof c.pageNumber === 'number' &&
            Array.isArray(c.box2d) &&
            c.box2d.length === 4
        )
      : [];

    const hasImageSignal = matchedTokens.length > 0 || crops.length > 0;
    const rawConfidence =
      typeof raw.imageConfidence === 'number' && Number.isFinite(raw.imageConfidence)
        ? Math.max(0, Math.min(1, raw.imageConfidence))
        : hasImageSignal
        ? 0.7
        : 1;

    let imageMatchStatus: 'verified' | 'needs_review' | 'manual' | undefined;
    if (hasImageSignal || raw.imageMatchStatus === 'needs_review') {
      imageMatchStatus =
        raw.imageMatchStatus === 'verified' && rawConfidence >= 0.78
          ? 'verified'
          : 'needs_review';
    }

    const draftIdx = drafts.length;
    if (matchedTokens.length === 0 && crops.length > 0) {
      cropRequests.push({ draftIdx, crop: crops[0] });
    }

    const cleanExp = stripImageTokens(String(raw.explanation || '')).trim();
    const matchReason = String(raw.imageMatchReason || '').trim().slice(0, 320);

    drafts.push({
      draftId: `ai_${baseTs}_${idx}`,
      subjectId: normalizeSubjectId(defaults.subjectId, 'matematika'),
      grade: Math.max(1, Math.min(6, Math.round(defaults.grade || 4))),
      chapterTitle: (defaults.chapterTitle || 'Bab 1: Materi Utama').trim().slice(0, 120),
      subchapterTitle: raw.questionNumber
        ? `Soal #${raw.questionNumber}`
        : `Soal #${idx + 1}`,
      type,
      difficulty,
      weight: type === 'essay' ? 20 : 10,
      question: cleanQuestion,
      storyContext: stripImageTokens(String(raw.storyContext || '')).trim(),
      imageKey: '',
      options: needsOptions
        ? options.length >= 2
          ? options
          : ['Pilihan A', 'Pilihan B', 'Pilihan C', 'Pilihan D']
        : [],
      matchingLeft: [],
      matchingRight: [],
      answerKey,
      essayRubric: type === 'essay' ? buildDefaultEssayRubric(20) : undefined,
      explanation: cleanExp,
      published: true,
      hasAnswerKey,
      needsKeyReview: !hasAnswerKey,
      selectedForPublish: hasAnswerKey && imageMatchStatus !== 'needs_review',
      sourceFileId: defaults.sourceFileId,
      sourceFileName: defaults.sourceFileName,
      matchedImageToken: matchedTokens[0],
      matchedImageTokens: matchedTokens,
      imageSource: hasImageSignal ? 'document_extraction' : 'none',
      imageMatchStatus,
      imageConfidence: rawConfidence,
      imageMatchReason: matchReason,
      needsImageReview: imageMatchStatus === 'needs_review',
      sourcePageNumber:
        typeof raw.sourcePageNumber === 'number' && raw.sourcePageNumber >= 1
          ? Math.round(raw.sourcePageNumber)
          : undefined,
      extractionNote:
        imageMatchStatus === 'verified'
          ? 'Gambar otomatis diekstrak & dicocokkan AI Vision dari dokumen sumber.'
          : imageMatchStatus === 'needs_review'
          ? matchReason || 'AI Vision menyarankan verifikasi kecocokan gambar sebelum menyimpan.'
          : undefined,
    });
  });

  return { drafts, cropRequests };
}

export function validateDraftForQuestionBank(
  draft: QuestionImportDraft,
  allowedGrades: number[]
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!allowedGrades.includes(draft.grade)) {
    errors.push(`Kelas ${draft.grade} berada di luar cakupan kelas izin Anda (Kelas ${allowedGrades.join(', ')}).`);
  }

  if (!hasValidAnswerKeyForDraft(draft)) {
    errors.push('Kunci jawaban belum dipilih atau belum valid.');
  }

  const input = draftToQuestionInput(draft);
  const coreCheck = validateAssessmentQuestionInput(input);
  if (!coreCheck.valid) {
    for (const msg of Object.values(coreCheck.errors)) {
      if (!errors.includes(msg)) errors.push(msg);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Parser teks terstruktur untuk dokumen PDF, DOCX, dan PPTX.
 * Mengenali soal bernomor (1., 1), Soal 1:), opsi A–D, Kunci Jawaban, dan Pembahasan.
 * Tidak pernah mengarang kunci jawaban bila tidak tertulis di dokumen.
 */
export function parseTextToQuestionDrafts(
  rawText: string,
  defaults: {
    subjectId: string;
    grade: number;
    chapterTitle: string;
    sourceFileId?: string;
    sourceFileName?: string;
  }
): QuestionImportDraft[] {
  const cleaned = rawText
    .replace(/\r\n/g, '\n')
    .replace(/\u00A0/g, ' ')
    .trim();
  if (cleaned.length < 8) return [];

  // Put every inline image marker on its own line so option/question parsing stays clean
  const markerNormalized = cleaned.replace(
    /\[\[SKA_IMG_([a-zA-Z0-9_-]+)\]\]/g,
    '\n[[SKA_IMG_$1]]\n'
  );

  // Normalize inline options like "A. 10  B. 12  C. 14  D. 16" onto separate lines
  const normalized = markerNormalized.replace(
    /\s+([A-Da-d][\.\)])\s+/g,
    (match, label, offset, full) => {
      const before = full.slice(Math.max(0, offset - 1), offset);
      return before === '\n' ? match : `\n${label} `;
    }
  );

  // Split by numbered question prefixes (1. / 1) / Soal 1.)
  const rawSegments = normalized
    .split(/(?:^|\n)\s*(?=(?:soal\s+)?\d{1,2}[\.\):]\s+\S)/i)
    .map((b) => b.trim())
    .filter(Boolean);

  // Capture any image markers placed immediately BEFORE question #1
  let preambleTokens: string[] = [];
  const blocks: string[] = [];
  for (let s = 0; s < rawSegments.length; s += 1) {
    const seg = rawSegments[s];
    const startsWithNumber = /^(?:soal\s+)?\d{1,2}[\.\):]\s+\S/i.test(seg);
    if (!startsWithNumber && blocks.length === 0) {
      const foundTokens = extractImageTokens(seg);
      if (foundTokens.length > 0) {
        preambleTokens = [...preambleTokens, ...foundTokens];
      }
      continue;
    }
    if (seg.length >= 6) {
      blocks.push(seg);
    }
  }

  interface ParsedCandidate {
    draft: QuestionImportDraft;
    stemTokens: string[];
    trailingTokens: string[];
  }

  const candidates: ParsedCandidate[] = [];
  const baseTs = Date.now();

  for (let i = 0; i < Math.min(blocks.length, 40); i += 1) {
    const rawBlock = blocks[i].replace(/^(?:soal\s+)?\d{1,2}[\.\):]\s+/i, '').trim();
    const lines = rawBlock
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) continue;

    const stemLines: string[] = [];
    const options: string[] = [];
    const stemTokens: string[] = [];
    const trailingTokens: string[] = [];
    let keyText = '';
    let explanation = '';
    let seenOptionsOrFooter = false;

    for (const line of lines) {
      const lineTokens = extractImageTokens(line);
      const cleanLine = stripImageTokens(line);

      if (lineTokens.length > 0) {
        if (!seenOptionsOrFooter) {
          stemTokens.push(...lineTokens);
        } else {
          trailingTokens.push(...lineTokens);
        }
      }

      if (!cleanLine) continue;

      const keyMatch = cleanLine.match(
        /^(?:kunci(?:\s+jawaban)?|jawaban(?:\s+benar)?|answer(?:\s+key)?)\s*[:=\-]\s*(.+)$/i
      );
      if (keyMatch) {
        keyText = keyMatch[1].trim();
        seenOptionsOrFooter = true;
        continue;
      }

      const expMatch = cleanLine.match(/^(?:pembahasan|penjelasan|explanation)\s*[:=\-]\s*(.+)$/i);
      if (expMatch) {
        explanation = expMatch[1].trim();
        seenOptionsOrFooter = true;
        continue;
      }

      const optMatch = cleanLine.match(/^([A-Fa-f])[\.\)]\s+(.+)$/);
      if (optMatch) {
        options.push(optMatch[2].trim());
        seenOptionsOrFooter = true;
        continue;
      }

      if (options.length === 0) {
        stemLines.push(cleanLine);
      } else if (explanation) {
        explanation = `${explanation} ${cleanLine}`.trim();
      } else {
        options[options.length - 1] = `${options[options.length - 1]} ${cleanLine}`.trim();
      }
    }

    const questionText = stripImageTokens(stemLines.join(' ')).trim();
    if (questionText.length < 5) continue;

    let type: AssessmentQuestionType = options.length >= 2 ? 'multiple-choice' : 'essay';
    const answerKey: AssessmentAnswerKey = {};
    let hasAnswerKey = false;

    if (options.length >= 2) {
      if (keyText) {
        const multiLetters = keyText
          .toUpperCase()
          .split(/[,;&\s]+/)
          .map((t) => t.replace(/[^A-F]/g, ''))
          .filter((t) => t.length === 1);
        const indices = Array.from(
          new Set(
            multiLetters
              .map((ch) => ch.charCodeAt(0) - 65)
              .filter((idx) => idx >= 0 && idx < options.length)
          )
        ).sort((a, b) => a - b);

        if (indices.length > 1) {
          type = 'complex-multiple-choice';
          answerKey.correctIndices = indices;
          hasAnswerKey = true;
        } else if (indices.length === 1) {
          answerKey.correctIndex = indices[0];
          hasAnswerKey = true;
        } else {
          // Try matching option text directly
          const matchedOptIdx = options.findIndex(
            (o) => o.toLowerCase() === keyText.toLowerCase()
          );
          if (matchedOptIdx >= 0) {
            answerKey.correctIndex = matchedOptIdx;
            hasAnswerKey = true;
          }
        }
      }
    } else if (/^(benar|salah|true|false)$/i.test(keyText)) {
      type = 'true-false';
      answerKey.correctBoolean = /^(benar|true)$/i.test(keyText);
      hasAnswerKey = true;
    } else if (questionText.includes('...') || questionText.includes('____')) {
      type = 'short-answer';
      if (keyText) {
        const accepted = keyText
          .split(/[|,;]/)
          .map((s) => s.trim())
          .filter(Boolean);
        if (accepted.length > 0) {
          answerKey.acceptedAnswers = accepted;
          hasAnswerKey = true;
        }
      }
    } else if (keyText) {
      type = 'essay';
      answerKey.sampleEssayAnswer = keyText;
      answerKey.essayKeywords = keyText
        .split(/[|,]/)
        .map((s) => s.trim())
        .filter((s) => s.length >= 2)
        .slice(0, 6);
      hasAnswerKey = true;
    }

    candidates.push({
      stemTokens,
      trailingTokens,
      draft: {
        draftId: `imp_${baseTs}_${i}`,
        subjectId: normalizeSubjectId(defaults.subjectId, 'matematika'),
        grade: Math.max(1, Math.min(6, defaults.grade || 4)),
        chapterTitle: defaults.chapterTitle.trim() || 'Bab 1: Materi Utama',
        subchapterTitle: `Soal #${candidates.length + 1}`,
        type,
        difficulty: 'sedang',
        weight: type === 'essay' ? 20 : 10,
        question: questionText,
        storyContext: '',
        imageKey: '',
        options: options.length >= 2 ? options.slice(0, 6) : [],
        matchingLeft: [],
        matchingRight: [],
        answerKey,
        essayRubric: type === 'essay' ? buildDefaultEssayRubric(20) : undefined,
        explanation:
          explanation ||
          (hasAnswerKey
            ? 'Sesuai kunci jawaban pada dokumen sumber.'
            : ''),
        published: true,
        hasAnswerKey,
        needsKeyReview: !hasAnswerKey,
        selectedForPublish: hasAnswerKey,
        sourceFileId: defaults.sourceFileId,
        sourceFileName: defaults.sourceFileName,
        extractionNote: hasAnswerKey
          ? 'Pertanyaan, opsi, dan kunci jawaban terdeteksi otomatis. Periksa kembali sebelum menyimpan.'
          : 'Kunci jawaban tidak ditemukan di dokumen. Pilih kunci jawaban sebelum menyimpan.',
      },
    });
  }

  // Resolve exact image-to-question ownership using stem, preamble, and trailing markers
  if (candidates.length > 0) {
    // 1. Assign stem markers directly to their owning question
    for (const c of candidates) {
      if (c.stemTokens.length > 0) {
        c.draft.matchedImageToken = c.stemTokens[0];
      }
    }

    // 2. Preamble markers before Question #1 attach to Question #1 if it doesn't have an image yet
    if (preambleTokens.length > 0 && !candidates[0].draft.matchedImageToken) {
      candidates[0].draft.matchedImageToken = preambleTokens[0];
    }

    // 3. Trailing markers at the end of block i belong to block i unless block i+1 clearly points "di atas"
    for (let i = 0; i < candidates.length; i += 1) {
      const curr = candidates[i];
      if (curr.trailingTokens.length === 0) continue;

      const next = i + 1 < candidates.length ? candidates[i + 1] : null;
      const nextNeedsAboveImage =
        Boolean(next) &&
        !next!.draft.matchedImageToken &&
        textMentionsAboveImage(next!.draft.question);
      const currHasImageOrNoVisual =
        Boolean(curr.draft.matchedImageToken) || !textMentionsVisual(curr.draft.question);

      if (next && nextNeedsAboveImage && currHasImageOrNoVisual) {
        next.draft.matchedImageToken = curr.trailingTokens[0];
      } else if (!curr.draft.matchedImageToken) {
        curr.draft.matchedImageToken = curr.trailingTokens[0];
      } else if (next && !next.draft.matchedImageToken) {
        next.draft.matchedImageToken = curr.trailingTokens[0];
      }
    }
  }

  return candidates.map((c) => c.draft);
}

function pickCell(row: Record<string, unknown>, keys: string[]): string {
  const entries = Object.entries(row);
  for (const key of keys) {
    const found = entries.find(
      ([k]) => k.trim().toLowerCase().replace(/\s+/g, '_') === key.toLowerCase()
    );
    if (found && String(found[1] ?? '').trim() !== '') {
      return String(found[1]).trim();
    }
  }
  return '';
}

export function parseExcelRowsToQuestionDrafts(
  rows: Record<string, unknown>[],
  defaults: {
    subjectId: string;
    grade: number;
    chapterTitle: string;
    sourceFileId?: string;
    sourceFileName?: string;
  }
): { drafts: QuestionImportDraft[]; skippedRows: number } {
  const drafts: QuestionImportDraft[] = [];
  let skippedRows = 0;
  const baseTs = Date.now();

  rows.forEach((row, idx) => {
    const question = pickCell(row, ['pertanyaan', 'soal', 'question']);
    if (question.length < 5) {
      skippedRows += 1;
      return;
    }

    const rawType = pickCell(row, ['tipe_soal', 'jenis_soal', 'type']).toLowerCase();
    const validTypes: AssessmentQuestionType[] = [
      'multiple-choice',
      'complex-multiple-choice',
      'true-false',
      'short-answer',
      'matching',
      'essay',
      'image-based',
      'story-problem',
    ];
    let type: AssessmentQuestionType = validTypes.includes(rawType as AssessmentQuestionType)
      ? (rawType as AssessmentQuestionType)
      : 'multiple-choice';

    const options = [
      pickCell(row, ['opsi_a', 'pilihan_a', 'a']),
      pickCell(row, ['opsi_b', 'pilihan_b', 'b']),
      pickCell(row, ['opsi_c', 'pilihan_c', 'c']),
      pickCell(row, ['opsi_d', 'pilihan_d', 'd']),
      pickCell(row, ['opsi_e', 'pilihan_e', 'e']),
    ].filter(Boolean);

    if (!validTypes.includes(rawType as AssessmentQuestionType) && options.length < 2) {
      type = 'essay';
    }

    const rawKey = pickCell(row, ['kunci_jawaban', 'kunci', 'answer_key', 'jawaban']);
    const answerKey: AssessmentAnswerKey = {};
    let hasAnswerKey = false;

    if (
      type === 'multiple-choice' ||
      type === 'image-based' ||
      type === 'story-problem'
    ) {
      const upper = rawKey.trim().toUpperCase();
      const letterIdx = ['A', 'B', 'C', 'D', 'E', 'F'].indexOf(upper.charAt(0));
      if (letterIdx >= 0 && letterIdx < options.length) {
        answerKey.correctIndex = letterIdx;
        hasAnswerKey = true;
      } else if (rawKey) {
        const matchIdx = options.findIndex(
          (o) => o.toLowerCase() === rawKey.toLowerCase()
        );
        if (matchIdx >= 0) {
          answerKey.correctIndex = matchIdx;
          hasAnswerKey = true;
        }
      }
    } else if (type === 'complex-multiple-choice') {
      const indices = rawKey
        .toUpperCase()
        .split(/[,;|/\s]+/)
        .map((c) => ['A', 'B', 'C', 'D', 'E', 'F'].indexOf(c.trim()))
        .filter((i) => i >= 0 && i < options.length);
      if (indices.length > 0) {
        answerKey.correctIndices = Array.from(new Set(indices)).sort((a, b) => a - b);
        hasAnswerKey = true;
      }
    } else if (type === 'true-false') {
      if (/^(benar|true|ya|b|1)$/i.test(rawKey)) {
        answerKey.correctBoolean = true;
        hasAnswerKey = true;
      } else if (/^(salah|false|tidak|s|0)$/i.test(rawKey)) {
        answerKey.correctBoolean = false;
        hasAnswerKey = true;
      }
    } else if (type === 'short-answer') {
      const accepted = rawKey
        .split(/[|,]/)
        .map((s) => s.trim())
        .filter(Boolean);
      if (accepted.length > 0) {
        answerKey.acceptedAnswers = accepted;
        hasAnswerKey = true;
      }
    } else if (type === 'essay') {
      if (rawKey) {
        const keywords = rawKey
          .split(/[|,]/)
          .map((s) => s.trim())
          .filter(Boolean);
        answerKey.essayKeywords = keywords;
        answerKey.sampleEssayAnswer = rawKey;
        hasAnswerKey = true;
      }
    }

    const rawDiff = pickCell(row, ['kesulitan', 'difficulty']).toLowerCase();
    const difficulty: AssessmentDifficulty =
      rawDiff === 'mudah' || rawDiff === 'sedang' || rawDiff === 'sulit' ? rawDiff : 'sedang';

    const gradeNum = Number(pickCell(row, ['kelas', 'grade'])) || defaults.grade;
    const weightNum = Number(pickCell(row, ['bobot', 'weight'])) || (type === 'essay' ? 20 : 10);
    const subjectId = normalizeSubjectId(
      pickCell(row, ['mata_pelajaran', 'mapel', 'subject_id', 'subject']),
      defaults.subjectId
    );
    const chapterTitle =
      pickCell(row, ['bab', 'chapter', 'chapter_title']) ||
      defaults.chapterTitle ||
      'Bab 1: Materi Utama';
    const subchapterTitle =
      pickCell(row, ['subbab', 'submateri', 'subchapter']) || `Baris Excel #${idx + 1}`;
    const storyContext = pickCell(row, ['konteks_cerita', 'cerita', 'story_context']);
    const explanation = pickCell(row, ['pembahasan', 'explanation']);
    const imageKey = pickCell(row, ['url_gambar', 'gambar', 'image_key', 'image_url']);

    drafts.push({
      draftId: `xlsx_${baseTs}_${idx}`,
      subjectId,
      grade: Math.max(1, Math.min(6, Math.round(gradeNum))),
      chapterTitle,
      subchapterTitle,
      type,
      difficulty,
      weight: Math.max(1, Math.min(100, Math.round(weightNum))),
      question,
      storyContext,
      imageKey,
      options:
        type === 'multiple-choice' ||
        type === 'complex-multiple-choice' ||
        type === 'image-based' ||
        type === 'story-problem'
          ? options.length >= 2
            ? options
            : ['Pilihan A', 'Pilihan B', 'Pilihan C', 'Pilihan D']
          : [],
      matchingLeft: [],
      matchingRight: [],
      answerKey,
      essayRubric: type === 'essay' ? buildDefaultEssayRubric(weightNum) : undefined,
      explanation: explanation || (hasAnswerKey ? 'Sesuai kunci jawaban pada file Excel.' : ''),
      published: true,
      hasAnswerKey,
      needsKeyReview: !hasAnswerKey,
      selectedForPublish: hasAnswerKey,
      sourceFileId: defaults.sourceFileId,
      sourceFileName: defaults.sourceFileName,
      extractionNote: hasAnswerKey
        ? 'Dibaca dari baris Excel. Periksa sebelum menyimpan ke Bank Soal.'
        : 'Kunci jawaban pada baris Excel kosong atau tidak dikenali. Mohon lengkapi sebelum menyimpan.',
    });
  });

  return { drafts, skippedRows };
}
