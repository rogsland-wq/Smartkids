import { ASSESSMENT_MODE_META, evaluateSingleQuestion } from './assessmentEngine';
import type {
  AssessmentDifficulty,
  AssessmentQuestionRecord,
  AssessmentResultRecord,
  DiagnosisEvidenceLevel,
  DiagnosisRecommendation,
  DiagnosisThresholdConfig,
  DiagnosisThresholdValues,
  ErrorPatternInsight,
  ErrorPatternType,
  LearningDiagnosisRecord,
  MasteryCategory,
  SubmaterialDiagnosisItem,
  SubjectData,
  SubjectDiagnosisSummary,
  AbilityTrendPoint,
} from '../types/app';

export const DEFAULT_DIAGNOSIS_THRESHOLDS: DiagnosisThresholdValues = {
  masteredMin: 85,
  developingMin: 60,
  minQuestionsRequired: 3,
  minAttemptsRequired: 1,
};

export const MASTERY_CATEGORY_META: Record<
  MasteryCategory,
  {
    label: string;
    shortLabel: string;
    studentLabel: string;
    description: string;
    badgeClass: string;
    barTheme: 'green' | 'yellow' | 'blue' | 'purple';
    colorHex: string;
  }
> = {
  mastered: {
    label: 'SUDAH DIKUASAI',
    shortLabel: 'Sudah Dikuasai',
    studentLabel: 'Hebat! Sudah Dikuasai',
    description: 'Kemampuan pada materi ini sangat baik dan konsisten didukung data latihan.',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    barTheme: 'green',
    colorHex: '#059669',
  },
  needs_improvement: {
    label: 'PERLU DITINGKATKAN',
    shortLabel: 'Perlu Ditingkatkan',
    studentLabel: 'Terus Berlatih, Hampir Kuasai!',
    description: 'Pemahaman dasar sudah terbentuk, namun perlu latihan tambahan agar makin mantap.',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    barTheme: 'yellow',
    colorHex: '#D97706',
  },
  not_mastered: {
    label: 'BELUM DIKUASAI',
    shortLabel: 'Belum Dikuasai',
    studentLabel: 'Yuk Pelajari Lagi Pelan-Pelan',
    description: 'Memerlukan pengulangan materi dasar dan pendampingan bertahap sesuai data latihan.',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
    barTheme: 'purple',
    colorHex: '#E11D48',
  },
  insufficient_data: {
    label: 'DATA BELUM MEMADAI',
    shortLabel: 'Data Belum Memadai',
    studentLabel: 'Baru Dimulai — Yuk Latihan Lagi',
    description: 'Jumlah soal/latihan masih terlalu sedikit untuk menyimpulkan tingkat penguasaan.',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-300',
    barTheme: 'blue',
    colorHex: '#64748B',
  },
};

export const ERROR_PATTERN_META: Record<
  ErrorPatternType,
  {
    label: string;
    shortDesc: string;
    studentHint: string;
    parentTeacherHint: string;
  }
> = {
  concept_error: {
    label: 'Kesalahan konsep',
    shortDesc: 'Kekeliruan memahami prinsip inti pada materi atau submateri tertentu.',
    studentHint: 'Yuk baca ulang ringkasan materi agar konsep dasarnya makin jelas.',
    parentTeacherHint: 'Ulangi penjelasan konsep inti dengan contoh konkret sebelum latihan soal sulit.',
  },
  calculation_error: {
    label: 'Kesalahan perhitungan',
    shortDesc: 'Langkah atau pemahaman mendekati benar, tetapi hasil hitungan akhir meleset.',
    studentHint: 'Coba hitung ulang satu langkah demi satu langkah dengan kertas coretan.',
    parentTeacherHint: 'Latih ketepatan hitung dasar secara bertahap dan biasakan memeriksa hasil akhir.',
  },
  reading_error: {
    label: 'Kesalahan membaca soal',
    shortDesc: 'Kekeliruan menangkap informasi penting pada soal cerita atau teks panjang.',
    studentHint: 'Garis bawahi kata kunci dan pertanyaan akhir sebelum memilih jawaban.',
    parentTeacherHint: 'Ajak siswa menceritakan kembali maksud soal cerita dengan bahasanya sendiri.',
  },
  careless_error: {
    label: 'Kurang teliti',
    shortDesc: 'Terdapat soal kosong/terlewat atau pengerjaan terlalu cepat pada soal tingkat mudah.',
    studentHint: 'Luangkan waktu beberapa detik untuk memeriksa ulang jawaban sebelum selesai.',
    parentTeacherHint: 'Bangun kebiasaan cek ulang seluruh nomor soal terutama yang kosong.',
  },
  instruction_error: {
    label: 'Belum memahami instruksi',
    shortDesc: 'Format jawaban belum sesuai perintah soal (pilihan ganda kompleks, menjodohkan, atau uraian).',
    studentHint: 'Perhatikan petunjuk soal apakah perlu memilih lebih dari satu jawaban atau memasangkan semua item.',
    parentTeacherHint: 'Periksa pemahaman siswa terhadap petunjuk pengerjaan untuk tipe soal non-pilihan ganda.',
  },
};

const PREREQUISITE_PAIRS: Array<{
  basicKeywords: string[];
  advancedKeywords: string[];
  basicLabel: string;
  advancedLabel: string;
}> = [
  {
    basicKeywords: ['penjumlahan', 'pengurangan', 'tambah', 'kurang'],
    advancedKeywords: ['perkalian', 'kali'],
    basicLabel: 'penjumlahan dan pengurangan',
    advancedLabel: 'perkalian',
  },
  {
    basicKeywords: ['perkalian', 'kali'],
    advancedKeywords: ['pembagian', 'bagi'],
    basicLabel: 'perkalian dasar',
    advancedLabel: 'pembagian',
  },
  {
    basicKeywords: ['pembagian', 'bagi', 'pecahan sederhana'],
    advancedKeywords: ['pecahan senilai', 'operasi pecahan', 'desimal', 'persen'],
    basicLabel: 'konsep pembagian dan pecahan dasar',
    advancedLabel: 'pecahan lanjutan',
  },
  {
    basicKeywords: ['ide pokok', 'kalimat utama', 'kosakata'],
    advancedKeywords: ['kesimpulan', 'ringkasan', 'paragraf'],
    basicLabel: 'menemukan ide pokok',
    advancedLabel: 'menyusun ringkasan',
  },
];

function clampScore(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

function clampString(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

/**
 * Validasi ambang batas penguasaan yang dikonfigurasi guru.
 */
export function validateDiagnosisThresholds(
  input: Partial<DiagnosisThresholdValues>
): { ok: boolean; errors: string[]; values: DiagnosisThresholdValues } {
  const masteredMin = Math.round(input.masteredMin ?? DEFAULT_DIAGNOSIS_THRESHOLDS.masteredMin);
  const developingMin = Math.round(input.developingMin ?? DEFAULT_DIAGNOSIS_THRESHOLDS.developingMin);
  const minQuestionsRequired = Math.round(
    input.minQuestionsRequired ?? DEFAULT_DIAGNOSIS_THRESHOLDS.minQuestionsRequired
  );
  const minAttemptsRequired = Math.round(
    input.minAttemptsRequired ?? DEFAULT_DIAGNOSIS_THRESHOLDS.minAttemptsRequired
  );

  const errors: string[] = [];

  if (!Number.isFinite(masteredMin) || masteredMin < 50 || masteredMin > 100) {
    errors.push('Ambang "Sudah Dikuasai" harus berada di rentang 50–100.');
  }
  if (!Number.isFinite(developingMin) || developingMin < 10 || developingMin > 95) {
    errors.push('Ambang "Perlu Ditingkatkan" harus berada di rentang 10–95.');
  }
  if (developingMin >= masteredMin) {
    errors.push('Ambang "Perlu Ditingkatkan" harus lebih kecil dari ambang "Sudah Dikuasai".');
  }
  if (!Number.isFinite(minQuestionsRequired) || minQuestionsRequired < 2 || minQuestionsRequired > 20) {
    errors.push('Minimal jumlah soal analisis harus berada di rentang 2–20 agar tidak menyimpulkan dari satu soal.');
  }
  if (!Number.isFinite(minAttemptsRequired) || minAttemptsRequired < 1 || minAttemptsRequired > 10) {
    errors.push('Minimal jumlah sesi latihan harus berada di rentang 1–10.');
  }

  return {
    ok: errors.length === 0,
    errors,
    values: {
      masteredMin: Math.max(50, Math.min(100, masteredMin)),
      developingMin: Math.max(10, Math.min(Math.min(95, masteredMin - 1), developingMin)),
      minQuestionsRequired: Math.max(2, Math.min(20, minQuestionsRequired)),
      minAttemptsRequired: Math.max(1, Math.min(10, minAttemptsRequired)),
    },
  };
}

/**
 * Memilih konfigurasi ambang batas terbaik:
 * 1. Spesifik mapel & kelas
 * 2. Spesifik mapel (semua kelas, grade=0)
 * 3. Spesifik kelas ('default')
 * 4. Default global ('default', grade=0)
 * 5. Fallback konstanta bawaan (85 / 60 / min 3 soal)
 */
export function resolveThresholdsForSubject(
  configs: DiagnosisThresholdConfig[],
  subjectId: string,
  grade: number
): DiagnosisThresholdValues {
  const safeFind = (match: (c: DiagnosisThresholdConfig) => boolean) => configs.find(match);
  const picked =
    safeFind((c) => c.subjectId === subjectId && c.grade === grade) ??
    safeFind((c) => c.subjectId === subjectId && c.grade === 0) ??
    safeFind((c) => c.subjectId === 'default' && c.grade === grade) ??
    safeFind((c) => c.subjectId === 'default' && c.grade === 0);

  if (!picked) return { ...DEFAULT_DIAGNOSIS_THRESHOLDS };

  const validated = validateDiagnosisThresholds(picked);
  return validated.ok ? validated.values : { ...DEFAULT_DIAGNOSIS_THRESHOLDS };
}

/**
 * Mengklasifikasikan skor 0–100 menjadi kategori penguasaan.
 * Tidak boleh menyimpulkan kelemahan atau penguasaan dari satu soal saja!
 */
export function classifyMastery(
  score: number,
  thresholds: DiagnosisThresholdValues,
  totalQuestions: number,
  attemptsCount: number
): MasteryCategory {
  const safeMinQ = Math.max(2, thresholds.minQuestionsRequired);
  const safeMinA = Math.max(1, thresholds.minAttemptsRequired);
  if (totalQuestions < safeMinQ || attemptsCount < safeMinA) {
    return 'insufficient_data';
  }
  const safeScore = clampScore(score);
  if (safeScore >= thresholds.masteredMin) return 'mastered';
  if (safeScore >= thresholds.developingMin) return 'needs_improvement';
  return 'not_mastered';
}

export function isSamePrerequisiteKeyword(text: string, keywords: string[]): boolean {
  const lower = text.toLowerCase();
  return keywords.some((kw) => lower.includes(kw));
}

function getRecommendedParams(
  category: MasteryCategory,
  score: number
): { difficulty: AssessmentDifficulty; questionCount: number } {
  if (category === 'insufficient_data') {
    return { difficulty: 'sedang', questionCount: 5 };
  }
  if (category === 'not_mastered') {
    return { difficulty: 'mudah', questionCount: score < 40 ? 8 : 6 };
  }
  if (category === 'needs_improvement') {
    return { difficulty: 'sedang', questionCount: 5 };
  }
  return { difficulty: 'sulit', questionCount: 3 };
}

function extractNumericValue(raw: string | undefined): number | null {
  if (!raw) return null;
  const normalized = raw.replace(',', '.').match(/-?\d+(\.\d+)?/);
  if (!normalized) return null;
  const num = Number(normalized[0]);
  return Number.isFinite(num) ? num : null;
}

function computeSubchapterTrend(scoresChronological: number[]): SubmaterialDiagnosisItem['trend'] {
  if (scoresChronological.length < 2) return 'new';
  const latest = scoresChronological[scoresChronological.length - 1];
  const previous = scoresChronological[scoresChronological.length - 2];
  const delta = latest - previous;
  if (delta >= 8) return 'up';
  if (delta <= -8) return 'down';
  return 'stable';
}

function buildTrendPoints(
  resultsChronological: AssessmentResultRecord[],
  thresholds: DiagnosisThresholdValues
): AbilityTrendPoint[] {
  return resultsChronological.slice(-20).map((item) => {
    const d = new Date(item.createdAtMs);
    const shortDate = `${d.getDate()}/${d.getMonth() + 1}`;
    const fullDate = d.toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
    const score = clampScore(item.finalScore);
    // Single session trend point shows category based on threshold relative to its own question count
    const category = classifyMastery(score, thresholds, item.totalQuestions, 1);
    return {
      id: item.resultId,
      label: shortDate,
      fullDate,
      score,
      subjectName: clampString(item.subjectName, 60),
      modeTitle: ASSESSMENT_MODE_META[item.mode]?.title ?? 'Evaluasi',
      category,
    };
  });
}

function detectErrorPatterns(
  results: AssessmentResultRecord[],
  questionMap: Map<string, AssessmentQuestionRecord>
): ErrorPatternInsight[] {
  const counts: Record<ErrorPatternType, number> = {
    concept_error: 0,
    calculation_error: 0,
    reading_error: 0,
    careless_error: 0,
    instruction_error: 0,
  };
  const affected: Record<ErrorPatternType, Set<string>> = {
    concept_error: new Set(),
    calculation_error: new Set(),
    reading_error: new Set(),
    careless_error: new Set(),
    instruction_error: new Set(),
  };

  const wrongBySubchapter = new Map<string, number>();

  for (const res of results) {
    const avgSecPerQ =
      res.totalQuestions > 0 && res.durationSeconds > 0
        ? res.durationSeconds / res.totalQuestions
        : 0;
    const isRushedSession = avgSecPerQ > 0 && avgSecPerQ < 12 && res.incorrectCount > 0;

    if (res.unansweredCount > 0) {
      counts.careless_error += res.unansweredCount;
      for (const sc of res.subchapterScores) {
        if (sc.unansweredCount > 0) {
          affected.careless_error.add(sc.subchapterTitle);
        }
      }
    }

    if (isRushedSession && res.unansweredCount === 0) {
      counts.careless_error += 1;
      affected.careless_error.add(res.chapterTitle);
    }

    // Track answer-level patterns using questionBank when available
    let matchedQuestionCount = 0;
    for (const [qId, studentAnswer] of Object.entries(res.answers ?? {})) {
      const q = questionMap.get(qId);
      if (!q) continue;
      matchedQuestionCount += 1;

      const evalRes = evaluateSingleQuestion(q, studentAnswer);
      if (!evalRes.answered) continue; // already counted in unansweredCount
      if (evalRes.isCorrect || evalRes.needsManualReview) continue;

      const subLabel = q.subchapterTitle || res.chapterTitle;
      wrongBySubchapter.set(subLabel, (wrongBySubchapter.get(subLabel) ?? 0) + 1);

      // 1. Instruction errors: structural mismatch on non-MC types
      if (q.type === 'complex-multiple-choice') {
        const picked = studentAnswer.selectedIndices ?? [];
        const expected = q.answerKey.correctIndices ?? [];
        if (picked.length < expected.length || picked.length === 1) {
          counts.instruction_error += 1;
          affected.instruction_error.add(subLabel);
          continue;
        }
      }
      if (q.type === 'matching') {
        const pairs = studentAnswer.matchingPairs ?? {};
        const expectedPairs = Object.keys(q.answerKey.matchingMap ?? {}).length;
        if (Object.keys(pairs).length < expectedPairs) {
          counts.instruction_error += 1;
          affected.instruction_error.add(subLabel);
          continue;
        }
      }
      if (q.type === 'essay') {
        const text = (studentAnswer.essayText ?? '').trim();
        if (text.length > 0 && text.length < 15) {
          counts.instruction_error += 1;
          affected.instruction_error.add(subLabel);
          continue;
        }
      }

      // 2. Reading error: story problem or long prompt (>110 chars)
      if (q.type === 'story-problem' || q.type === 'image-based' || q.storyContext.length > 60 || q.question.length > 110) {
        counts.reading_error += 1;
        affected.reading_error.add(subLabel);
        continue;
      }

      // 3. Calculation error: math numeric close miss or math short-answer
      if (q.subjectId === 'matematika') {
        if (q.type === 'short-answer') {
          const expectedNum = extractNumericValue(q.answerKey.acceptedAnswers?.[0]);
          const studentNum = extractNumericValue(studentAnswer.textValue);
          if (expectedNum !== null && studentNum !== null) {
            counts.calculation_error += 1;
            affected.calculation_error.add(subLabel);
            continue;
          }
        }
        const looksArithmetic = /[+\-×x÷/:=]|hitung|hasil|berapa/i.test(q.question);
        if (looksArithmetic) {
          counts.calculation_error += 1;
          affected.calculation_error.add(subLabel);
          continue;
        }
      }

      // 4. Rushed easy question -> careless error
      if (isRushedSession && q.difficulty === 'mudah') {
        counts.careless_error += 1;
        affected.careless_error.add(subLabel);
        continue;
      }

      // 5. Default conceptual miss
      counts.concept_error += 1;
      affected.concept_error.add(subLabel);
    }

    // Fallback when historical result refers to questions not currently in questionMap
    if (matchedQuestionCount === 0 && res.incorrectCount > 0) {
      const targetSub =
        res.subchapterScores.find((s) => s.incorrectCount > 0)?.subchapterTitle ?? res.chapterTitle;
      wrongBySubchapter.set(targetSub, (wrongBySubchapter.get(targetSub) ?? 0) + res.incorrectCount);
      if (res.subjectId === 'matematika') {
        counts.calculation_error += Math.ceil(res.incorrectCount / 2);
        affected.calculation_error.add(targetSub);
        const rem = Math.floor(res.incorrectCount / 2);
        if (rem > 0) {
          counts.concept_error += rem;
          affected.concept_error.add(targetSub);
        }
      } else {
        counts.concept_error += res.incorrectCount;
        affected.concept_error.add(targetSub);
      }
    }
  }

  // Amplify concept_error when repeated mistakes happen in the same subchapter (>= 2 errors)
  for (const [sub, missCount] of wrongBySubchapter.entries()) {
    if (missCount >= 2 && counts.concept_error === 0) {
      counts.concept_error += 1;
      affected.concept_error.add(sub);
    }
  }

  const totalSignals = Object.values(counts).reduce((sum, v) => sum + v, 0);
  if (totalSignals === 0) return [];

  const order: ErrorPatternType[] = [
    'concept_error',
    'calculation_error',
    'reading_error',
    'careless_error',
    'instruction_error',
  ];

  const insights: ErrorPatternInsight[] = [];
  for (const type of order) {
    const count = counts[type];
    if (count <= 0) continue;
    const percentage = Math.round((count / totalSignals) * 100);
    const subs = Array.from(affected[type]).slice(0, 4).map((s) => clampString(s, 60));
    // Data-backed ONLY when pattern occurs >= 2 times across observed responses
    const evidenceLevel: DiagnosisEvidenceLevel = count >= 2 ? 'data_backed' : 'suspected';
    const meta = ERROR_PATTERN_META[type];
    const summary =
      evidenceLevel === 'data_backed'
        ? `${meta.shortDesc} Ditemukan ${count} kejadian pada ${subs.join(', ') || 'latihan terbaru'}.`
        : `Baru terdeteksi ${count} indikasi awal pada ${subs.join(', ') || 'latihan terbaru'} — masih dugaan dan perlu diperiksa kembali pada latihan berikutnya.`;

    insights.push({
      type,
      label: meta.label,
      count,
      percentage,
      evidenceLevel,
      summary: clampString(summary, 280),
      affectedSubchapters: subs,
    });
  }

  return insights.sort((a, b) => b.count - a.count).slice(0, 5);
}

function buildNarrativeSummary(params: {
  sufficientData: boolean;
  submaterials: SubmaterialDiagnosisItem[];
  subjects: SubjectDiagnosisSummary[];
  totalQuestions: number;
  minQuestionsRequired: number;
}): string {
  const { sufficientData, submaterials, subjects, totalQuestions, minQuestionsRequired } = params;

  if (!sufficientData) {
    if (totalQuestions === 0) {
      return 'Belum ada data kuis atau ujian yang dapat dianalisis. Kerjakan beberapa latihan terlebih dahulu agar sistem dapat membuat diagnosis kemampuan yang akurat.';
    }
    return `Baru tercatat ${totalQuestions} soal latihan (minimal ${minQuestionsRequired} soal untuk analisis akurat). Diagnosis belum dapat menyimpulkan kekuatan maupun kelemahan—lanjutkan latihan agar hasilnya benar-benar didukung data.`;
  }

  const masteredSubs = submaterials.filter((s) => s.category === 'mastered');
  const developingSubs = submaterials.filter((s) => s.category === 'needs_improvement');
  const weakSubs = submaterials.filter((s) => s.category === 'not_mastered');
  const insufficientSubs = submaterials.filter((s) => !s.isSufficientData);

  const listLabels = (items: string[]) => {
    if (items.length === 0) return '';
    if (items.length === 1) return items[0];
    if (items.length === 2) return `${items[0]} dan ${items[1]}`;
    return `${items.slice(0, -1).join(', ')}, serta ${items[items.length - 1]}`;
  };

  // Detect prerequisite relationship among developing/weak submaterials
  const needFocusLabels = [...weakSubs, ...developingSubs].map((s) => s.subchapterTitle);
  const needFocusCombined = needFocusLabels.join(' ').toLowerCase();
  const matchedPrereq = PREREQUISITE_PAIRS.find(
    (p) =>
      isSamePrerequisiteKeyword(needFocusCombined, p.basicKeywords) &&
      isSamePrerequisiteKeyword(needFocusCombined, p.advancedKeywords)
  );

  const parts: string[] = [];

  if (masteredSubs.length > 0 && (developingSubs.length > 0 || weakSubs.length > 0)) {
    const goodText = listLabels(masteredSubs.slice(0, 2).map((s) => s.subchapterTitle.toLowerCase()));
    const focusText = listLabels(
      [...weakSubs, ...developingSubs]
        .slice(0, 2)
        .map((s) => s.subchapterTitle.toLowerCase())
    );
    parts.push(
      `Siswa sudah menguasai ${goodText} dengan baik, tetapi masih perlu meningkatkan kemampuan ${focusText}.`
    );
  } else if (masteredSubs.length > 0) {
    const goodText = listLabels(masteredSubs.slice(0, 3).map((s) => s.subchapterTitle.toLowerCase()));
    parts.push(`Siswa sudah menguasai ${goodText} dengan sangat baik.`);
  } else if (weakSubs.length > 0 || developingSubs.length > 0) {
    const focusText = listLabels(
      [...weakSubs, ...developingSubs]
        .slice(0, 2)
        .map((s) => s.subchapterTitle.toLowerCase())
    );
    parts.push(`Siswa masih perlu meningkatkan pemahaman pada ${focusText}.`);
  } else {
    const bestSubj = subjects.find((s) => s.category === 'mastered');
    if (bestSubj) {
      parts.push(`Siswa menunjukkan penguasaan yang baik pada mata pelajaran ${bestSubj.subjectName}.`);
    } else {
      parts.push('Progres belajar siswa mulai terkumpul secara bertahap.');
    }
  }

  if (matchedPrereq) {
    parts.push(
      `Disarankan mengulang ${matchedPrereq.basicLabel} sebelum melanjutkan ke ${matchedPrereq.advancedLabel}.`
    );
  } else if (weakSubs.length > 0) {
    parts.push(
      `Disarankan mengulang materi dasar "${weakSubs[0].subchapterTitle}" terlebih dahulu dengan latihan tingkat mudah.`
    );
  } else if (developingSubs.length > 0) {
    parts.push(
      `Disarankan menambah latihan singkat pada "${developingSubs[0].subchapterTitle}" agar penguasaannya semakin mantap.`
    );
  } else if (insufficientSubs.length > 0) {
    parts.push(
      `Beberapa submateri seperti "${insufficientSubs[0].subchapterTitle}" masih membutuhkan tambahan soal agar analisis lebih lengkap.`
    );
  } else {
    parts.push('Siswa siap melanjutkan ke tantangan tingkat lebih tinggi dan soal analisis.');
  }

  return clampString(parts.join(' '), 500);
}

export interface ComputeLearningDiagnosisInput {
  studentId: string;
  studentName: string;
  classCode: string;
  grade: number;
  results: AssessmentResultRecord[];
  subjects?: SubjectData[];
  questionBank?: AssessmentQuestionRecord[];
  thresholdConfigs?: DiagnosisThresholdConfig[];
  nowMs?: number;
}

/**
 * Mesin inti Tahap 9: AI Learning Diagnosis (deterministik, terukur, bebas halusinasi).
 * Menggabungkan seluruh hasil kuis, ujian, riwayat jawaban, nilai per submateri,
 * frekuensi kesalahan, dan perkembangan nilai dari waktu ke waktu.
 */
export function computeLearningDiagnosis(
  input: ComputeLearningDiagnosisInput
): LearningDiagnosisRecord {
  const {
    studentId,
    studentName,
    classCode,
    grade,
    results,
    questionBank = [],
    thresholdConfigs = [],
    nowMs = Date.now(),
  } = input;

  const studentResults = results
    .filter((r) => !studentId || r.studentId === studentId)
    .sort((a, b) => a.createdAtMs - b.createdAtMs);

  const defaultThresholds = resolveThresholdsForSubject(thresholdConfigs, 'default', grade);
  const questionMap = new Map<string, AssessmentQuestionRecord>();
  for (const q of questionBank) {
    questionMap.set(q.questionId, q);
  }

  const totalAssessmentsAnalyzed = studentResults.length;
  const totalQuestionsAnalyzed = studentResults.reduce((sum, r) => sum + r.totalQuestions, 0);
  const sufficientData =
    totalAssessmentsAnalyzed >= defaultThresholds.minAttemptsRequired &&
    totalQuestionsAnalyzed >= defaultThresholds.minQuestionsRequired;

  // Overall weighted average score across saved results (separate from game level/XP!)
  let totalEarnedWeight = 0;
  let totalPossibleWeight = 0;
  for (const res of studentResults) {
    totalEarnedWeight += res.earnedWeight;
    totalPossibleWeight += res.totalWeight;
  }
  const overallScore =
    totalPossibleWeight > 0
      ? clampScore((totalEarnedWeight / totalPossibleWeight) * 100)
      : studentResults.length > 0
        ? clampScore(
            studentResults.reduce((sum, r) => sum + r.finalScore, 0) / studentResults.length
          )
        : 0;

  const overallCategory = classifyMastery(
    overallScore,
    defaultThresholds,
    totalQuestionsAnalyzed,
    totalAssessmentsAnalyzed
  );

  // Aggregate per-subject summaries
  const subjMap = new Map<
    string,
    {
      subjectId: string;
      subjectName: string;
      earnedWeight: number;
      totalWeight: number;
      totalQuestions: number;
      attemptsCount: number;
      correctCount: number;
      incorrectCount: number;
      unansweredCount: number;
    }
  >();

  // Aggregate per-submaterial summaries (chronological score tracking for trend arrow)
  const subMap = new Map<
    string,
    {
      subjectId: string;
      subjectName: string;
      chapterTitle: string;
      subchapterTitle: string;
      earnedWeight: number;
      totalWeight: number;
      totalQuestions: number;
      attemptsCount: number;
      correctCount: number;
      incorrectCount: number;
      unansweredCount: number;
      scoresByAttempt: number[];
    }
  >();

  for (const res of studentResults) {
    const subjAcc = subjMap.get(res.subjectId) ?? {
      subjectId: res.subjectId,
      subjectName: res.subjectName,
      earnedWeight: 0,
      totalWeight: 0,
      totalQuestions: 0,
      attemptsCount: 0,
      correctCount: 0,
      incorrectCount: 0,
      unansweredCount: 0,
    };
    subjAcc.earnedWeight += res.earnedWeight;
    subjAcc.totalWeight += res.totalWeight;
    subjAcc.totalQuestions += res.totalQuestions;
    subjAcc.attemptsCount += 1;
    subjAcc.correctCount += res.correctCount;
    subjAcc.incorrectCount += res.incorrectCount;
    subjAcc.unansweredCount += res.unansweredCount;
    subjMap.set(res.subjectId, subjAcc);

    for (const sc of res.subchapterScores) {
      const key = `${res.subjectId}|||${sc.chapterTitle}|||${sc.subchapterTitle}`;
      const subAcc = subMap.get(key) ?? {
        subjectId: res.subjectId,
        subjectName: res.subjectName,
        chapterTitle: sc.chapterTitle,
        subchapterTitle: sc.subchapterTitle,
        earnedWeight: 0,
        totalWeight: 0,
        totalQuestions: 0,
        attemptsCount: 0,
        correctCount: 0,
        incorrectCount: 0,
        unansweredCount: 0,
        scoresByAttempt: [],
      };
      subAcc.earnedWeight += sc.earnedWeight;
      subAcc.totalWeight += sc.totalWeight;
      subAcc.totalQuestions += sc.totalQuestions;
      subAcc.attemptsCount += 1;
      subAcc.correctCount += sc.correctCount;
      subAcc.incorrectCount += sc.incorrectCount;
      subAcc.unansweredCount += sc.unansweredCount;
      subAcc.scoresByAttempt.push(clampScore(sc.score));
      subMap.set(key, subAcc);
    }
  }

  const subjectSummaries: SubjectDiagnosisSummary[] = Array.from(subjMap.values())
    .map((item) => {
      const th = resolveThresholdsForSubject(thresholdConfigs, item.subjectId, grade);
      const score = item.totalWeight > 0 ? clampScore((item.earnedWeight / item.totalWeight) * 100) : 0;
      const category = classifyMastery(score, th, item.totalQuestions, item.attemptsCount);
      return {
        subjectId: item.subjectId,
        subjectName: clampString(item.subjectName, 60),
        score,
        category,
        isSufficientData: category !== 'insufficient_data',
        totalQuestions: item.totalQuestions,
        attemptsCount: item.attemptsCount,
        correctCount: item.correctCount,
        incorrectCount: item.incorrectCount,
        unansweredCount: item.unansweredCount,
      };
    })
    .sort((a, b) => a.score - b.score)
    .slice(0, 10);

  const submaterialDiagnoses: SubmaterialDiagnosisItem[] = Array.from(subMap.values())
    .map((item) => {
      const th = resolveThresholdsForSubject(thresholdConfigs, item.subjectId, grade);
      const score = item.totalWeight > 0 ? clampScore((item.earnedWeight / item.totalWeight) * 100) : 0;
      const category = classifyMastery(score, th, item.totalQuestions, item.attemptsCount);
      const rec = getRecommendedParams(category, score);
      return {
        chapterTitle: clampString(item.chapterTitle, 100),
        subchapterTitle: clampString(item.subchapterTitle, 100),
        subjectId: item.subjectId,
        subjectName: clampString(item.subjectName, 60),
        score,
        attemptsCount: item.attemptsCount,
        totalQuestions: item.totalQuestions,
        correctCount: item.correctCount,
        incorrectCount: item.incorrectCount,
        unansweredCount: item.unansweredCount,
        category,
        isSufficientData: category !== 'insufficient_data',
        trend: computeSubchapterTrend(item.scoresByAttempt),
        recommendedDifficulty: rec.difficulty,
        recommendedQuestionCount: rec.questionCount,
      };
    })
    .sort((a, b) => {
      const rank: Record<MasteryCategory, number> = {
        not_mastered: 0,
        needs_improvement: 1,
        insufficient_data: 2,
        mastered: 3,
      };
      if (rank[a.category] !== rank[b.category]) return rank[a.category] - rank[b.category];
      return a.score - b.score;
    })
    .slice(0, 30);

  const errorPatterns = detectErrorPatterns(studentResults, questionMap);
  const trendPoints = buildTrendPoints(studentResults, defaultThresholds);

  // Split conclusions: explicitly distinguish data-backed findings vs suspected hypotheses
  const dataBackedFindings: string[] = [];
  const suspectedHypotheses: string[] = [];

  for (const sub of submaterialDiagnoses) {
    if (sub.isSufficientData) {
      const catLabel = MASTERY_CATEGORY_META[sub.category].shortLabel;
      dataBackedFindings.push(
        clampString(
          `${sub.subjectName} – ${sub.subchapterTitle}: ${catLabel} (skor ${sub.score} dari ${sub.totalQuestions} soal, ${sub.attemptsCount} sesi).`,
          220
        )
      );
    } else {
      suspectedHypotheses.push(
        clampString(
          `${sub.subjectName} – ${sub.subchapterTitle}: baru ada ${sub.totalQuestions} soal (${sub.score}/100). Belum cukup data untuk menyimpulkan penguasaan—perlu tambahan latihan.`,
          220
        )
      );
    }
  }

  for (const pat of errorPatterns) {
    if (pat.evidenceLevel === 'data_backed') {
      dataBackedFindings.push(
        clampString(`Pola ${pat.label.toLowerCase()} terkonfirmasi (${pat.count} kejadian, ${pat.percentage}%).`, 220)
      );
    } else {
      suspectedHypotheses.push(
        clampString(`Dugaan awal ${pat.label.toLowerCase()} (${pat.count} kejadian) — perlu diverifikasi guru/orang tua pada sesi berikutnya.`, 220)
      );
    }
  }

  // Generate concrete, actionable recommendations
  const recommendations: DiagnosisRecommendation[] = [];

  for (const sub of submaterialDiagnoses) {
    if (recommendations.length >= 6) break;
    if (sub.category === 'not_mastered') {
      recommendations.push({
        id: `rec-${sub.subjectId}-${recommendations.length}`,
        priority: 'high',
        subjectId: sub.subjectId,
        subjectName: sub.subjectName,
        reviewMaterialTitle: `${sub.chapterTitle}: ${sub.subchapterTitle}`,
        practiceFocus: `Ulangi konsep dasar ${sub.subchapterTitle} dengan contoh bertahap`,
        difficulty: 'mudah',
        questionCount: sub.recommendedQuestionCount,
        nextTarget: `Capai minimal skor ${defaultThresholds.developingMin} pada latihan ulang`,
        rationale: `Skor ${sub.score}/100 dari ${sub.totalQuestions} soal (${sub.attemptsCount} sesi) berada di bawah batas ${defaultThresholds.developingMin}.`,
        evidenceLevel: 'data_backed',
      });
    } else if (sub.category === 'needs_improvement') {
      recommendations.push({
        id: `rec-${sub.subjectId}-${recommendations.length}`,
        priority: 'medium',
        subjectId: sub.subjectId,
        subjectName: sub.subjectName,
        reviewMaterialTitle: `${sub.chapterTitle}: ${sub.subchapterTitle}`,
        practiceFocus: `Latihan penguatan ${sub.subchapterTitle} untuk mengurangi kesalahan berulang`,
        difficulty: 'sedang',
        questionCount: sub.recommendedQuestionCount,
        nextTarget: `Tingkatkan skor dari ${sub.score} menuju ≥ ${defaultThresholds.masteredMin} (Sudah Dikuasai)`,
        rationale: `Sudah cukup paham (${sub.score}/100 dari ${sub.totalQuestions} soal), tinggal pemantapan.`,
        evidenceLevel: 'data_backed',
      });
    } else if (sub.category === 'insufficient_data') {
      recommendations.push({
        id: `rec-${sub.subjectId}-${recommendations.length}`,
        priority: 'low',
        subjectId: sub.subjectId,
        subjectName: sub.subjectName,
        reviewMaterialTitle: `${sub.chapterTitle}: ${sub.subchapterTitle}`,
        practiceFocus: `Kumpulkan minimal ${defaultThresholds.minQuestionsRequired} soal latihan pada ${sub.subchapterTitle}`,
        difficulty: 'sedang',
        questionCount: Math.max(3, defaultThresholds.minQuestionsRequired - sub.totalQuestions + 2),
        nextTarget: 'Lengkapi data latihan agar tingkat penguasaan dapat disimpulkan secara adil',
        rationale: `Baru dikerjakan ${sub.totalQuestions} soal sehingga sistem belum menyimpulkan kelemahan.`,
        evidenceLevel: 'suspected',
      });
    }
  }

  // Add error-pattern-specific tip recommendation when no high-priority recommendation exists
  if (errorPatterns.length > 0 && recommendations.length < 8) {
    const topPat = errorPatterns[0];
    const primarySubject = subjectSummaries[0];
    recommendations.push({
      id: `rec-pattern-${topPat.type}`,
      priority: topPat.evidenceLevel === 'data_backed' ? 'high' : 'low',
      subjectId: primarySubject?.subjectId ?? 'matematika',
      subjectName: primarySubject?.subjectName ?? 'Latihan Umum',
      reviewMaterialTitle: `Strategi Atasi ${topPat.label}`,
      practiceFocus: ERROR_PATTERN_META[topPat.type].parentTeacherHint,
      difficulty: topPat.evidenceLevel === 'data_backed' ? 'mudah' : 'sedang',
      questionCount: topPat.evidenceLevel === 'data_backed' ? 5 : 3,
      nextTarget: `Kurangi frekuensi ${topPat.label.toLowerCase()} pada kuis berikutnya`,
      rationale: topPat.summary,
      evidenceLevel: topPat.evidenceLevel,
    });
  }

  // If everything is mastered, add enrichment challenge recommendation
  if (recommendations.length === 0 && studentResults.length > 0) {
    const topSub = submaterialDiagnoses[0];
    recommendations.push({
      id: 'rec-enrichment',
      priority: 'low',
      subjectId: topSub?.subjectId ?? subjectSummaries[0]?.subjectId ?? 'matematika',
      subjectName: topSub?.subjectName ?? subjectSummaries[0]?.subjectName ?? 'Pengayaan',
      reviewMaterialTitle: topSub ? `Pengayaan: ${topSub.subchapterTitle}` : 'Tantangan Pengayaan',
      practiceFocus: 'Soal cerita dan analisis tingkat sulit untuk mengasah penalaran',
      difficulty: 'sulit',
      questionCount: 4,
      nextTarget: `Pertahankan konsistensi skor ≥ ${defaultThresholds.masteredMin}`,
      rationale: 'Seluruh submateri yang cukup data sudah berada di kategori Sudah Dikuasai.',
      evidenceLevel: 'data_backed',
    });
  }

  const narrativeSummary = buildNarrativeSummary({
    sufficientData,
    submaterials: submaterialDiagnoses,
    subjects: subjectSummaries,
    totalQuestions: totalQuestionsAnalyzed,
    minQuestionsRequired: defaultThresholds.minQuestionsRequired,
  });

  const lastAssessmentId =
    studentResults.length > 0 ? studentResults[studentResults.length - 1].resultId : '';

  return {
    studentId,
    studentName: clampString(studentName || 'Siswa Smart Kids', 80),
    classCode: clampString(classCode || `${Math.max(1, Math.min(6, grade))}A`, 12),
    grade: Math.max(1, Math.min(6, Math.round(grade || 4))),
    overallScore,
    overallCategory,
    thresholds: defaultThresholds,
    totalAssessmentsAnalyzed,
    totalQuestionsAnalyzed,
    sufficientData,
    narrativeSummary,
    subjectSummaries,
    submaterialDiagnoses,
    errorPatterns,
    recommendations: recommendations.slice(0, 8),
    trendPoints,
    dataBackedFindings: dataBackedFindings.slice(0, 8),
    suspectedHypotheses: suspectedHypotheses.slice(0, 8),
    lastAssessmentId,
    updatedAtMs: nowMs,
  };
}
