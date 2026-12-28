import type {
  AssessmentDifficulty,
  AssessmentEvaluationSummary,
  AssessmentMode,
  AssessmentQuestionInput,
  AssessmentQuestionRecord,
  AssessmentQuestionType,
  AssessmentResultRecord,
  AssessmentReviewStatus,
  AssessmentSessionRecord,
  EssayRubricGradeEntry,
  EssayRubricItem,
  ExamPolicyConfig,
  ExamResultPolicy,
  QuestionEvaluationResult,
  StudentAnswerValue,
  SubchapterScoreItem,
} from '../types/app';

export const QUESTION_TYPE_LABELS: Record<AssessmentQuestionType, string> = {
  'multiple-choice': 'Pilihan Ganda',
  'complex-multiple-choice': 'Pilihan Ganda Kompleks',
  'true-false': 'Benar / Salah',
  'short-answer': 'Isian Singkat',
  matching: 'Menjodohkan',
  essay: 'Uraian',
  'image-based': 'Soal Berbasis Gambar',
  'story-problem': 'Soal Cerita',
};

export const DIFFICULTY_LABELS: Record<AssessmentDifficulty, string> = {
  mudah: 'Mudah',
  sedang: 'Sedang',
  sulit: 'Sulit',
};

export const EXAM_RESULT_POLICY_LABELS: Record<ExamResultPolicy, { label: string; desc: string }> = {
  'score-and-review': {
    label: 'Tampilkan Nilai & Pembahasan',
    desc: 'Setelah ujian selesai, siswa langsung melihat skor akhir, kunci jawaban, dan pembahasan lengkap.',
  },
  'score-only': {
    label: 'Tampilkan Nilai Saja',
    desc: 'Siswa melihat nilai akhir dan jumlah benar, sedangkan kunci jawaban & pembahasan tetap disembunyikan.',
  },
  'teacher-release': {
    label: 'Menunggu Tinjauan Orang Tua',
    desc: 'Jawaban disimpan otomatis ke database; nilai akhir dan pembahasan baru dibuka setelah ditinjau Orang Tua.',
  },
};

export interface AssessmentModeMeta {
  id: AssessmentMode;
  title: string;
  subtitle: string;
  badge: string;
  accent: 'blue' | 'green' | 'purple' | 'amber';
  instantFeedback: boolean;
  usesTimerPolicy: boolean;
  usesResultPolicy: boolean;
  xpMultiplier: number;
}

export const ASSESSMENT_MODE_META: Record<AssessmentMode, AssessmentModeMeta> = {
  latihan: {
    id: 'latihan',
    title: 'Mode Latihan',
    subtitle: 'Belajar santai dengan pembahasan langsung setelah setiap jawaban diperiksa.',
    badge: 'Feedback Langsung',
    accent: 'green',
    instantFeedback: true,
    usesTimerPolicy: false,
    usesResultPolicy: false,
    xpMultiplier: 1,
  },
  kuis: {
    id: 'kuis',
    title: 'Mode Kuis',
    subtitle: 'Tantangan seru berhadiah bintang & XP. Kunci jawaban dibuka setelah kuis selesai.',
    badge: 'Bintang & XP',
    accent: 'blue',
    instantFeedback: false,
    usesTimerPolicy: false,
    usesResultPolicy: false,
    xpMultiplier: 1.25,
  },
  evaluasi: {
    id: 'evaluasi',
    title: 'Mode Evaluasi',
    subtitle: 'Uji penguasaan bab dengan penilaian berbobot sesuai pengaturan Orang Tua.',
    badge: 'Nilai Akademik',
    accent: 'purple',
    instantFeedback: false,
    usesTimerPolicy: true,
    usesResultPolicy: true,
    xpMultiplier: 1.35,
  },
  ujian: {
    id: 'ujian',
    title: 'Mode Ujian',
    subtitle: 'Ujian resmi berwaktu dengan simpan otomatis, konfirmasi akhir, dan aturan hasil Orang Tua.',
    badge: 'Timer & Aturan Orang Tua',
    accent: 'amber',
    instantFeedback: false,
    usesTimerPolicy: true,
    usesResultPolicy: true,
    xpMultiplier: 1.5,
  },
};

function normalizeShortText(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/,/g, '.')
    .replace(/\s+/g, ' ');
}

/**
 * Memastikan jawaban kosong/spasi/array kosong TIDAK PERNAH dianggap sudah dijawab.
 */
export function isAnswerProvided(
  question: AssessmentQuestionRecord,
  answer: StudentAnswerValue | undefined | null
): boolean {
  if (!answer) return false;

  switch (question.type) {
    case 'multiple-choice':
    case 'image-based':
    case 'story-problem':
      return typeof answer.selectedIndex === 'number' && Number.isInteger(answer.selectedIndex) && answer.selectedIndex >= 0;

    case 'complex-multiple-choice':
      return Array.isArray(answer.selectedIndices) && answer.selectedIndices.length > 0;

    case 'true-false':
      return typeof answer.booleanValue === 'boolean';

    case 'short-answer':
      return typeof answer.textValue === 'string' && answer.textValue.trim().length > 0;

    case 'matching': {
      if (!answer.matchingPairs || typeof answer.matchingPairs !== 'object') return false;
      return Object.values(answer.matchingPairs).some(
        (val) => typeof val === 'string' && val.trim().length > 0
      );
    }

    case 'essay':
      return typeof answer.essayText === 'string' && answer.essayText.trim().length > 0;

    default:
      return false;
  }
}

export function getPredicateFromScore(score: number): AssessmentEvaluationSummary['predicate'] {
  if (score >= 88) return 'Sangat Baik';
  if (score >= 75) return 'Baik';
  if (score >= 60) return 'Cukup';
  return 'Perlu Latihan';
}

/**
 * Mengembalikan rubrik penilaian uraian buatan guru, atau rubrik standar 3 kriteria
 * yang total poinnya tepat sama dengan bobot soal.
 */
export function getEffectiveEssayRubric(question: Pick<AssessmentQuestionRecord, 'weight' | 'essayRubric'>): EssayRubricItem[] {
  const maxWeight = Math.max(1, Math.round(Number(question.weight) || 10));
  const authored = (question.essayRubric ?? []).filter(
    (item) => item && item.criterion.trim().length > 0 && Number(item.maxPoints) > 0
  );
  if (authored.length > 0) {
    return authored.map((item, idx) => ({
      id: item.id || `rub_${idx + 1}`,
      criterion: item.criterion.trim(),
      maxPoints: Math.max(1, Math.round(Number(item.maxPoints))),
      description: (item.description || '').trim(),
    }));
  }
  const conceptPts = Math.max(1, Math.round(maxWeight * 0.5));
  const explainPts = Math.max(1, Math.round(maxWeight * 0.3));
  const clarityPts = Math.max(1, maxWeight - conceptPts - explainPts);
  const adjustedConcept = conceptPts + explainPts + clarityPts === maxWeight
    ? conceptPts
    : Math.max(1, maxWeight - explainPts - clarityPts);

  if (maxWeight < 3) {
    return [
      {
        id: 'rub_concept',
        criterion: 'Pemahaman Konsep',
        maxPoints: maxWeight,
        description: 'Ketepatan gagasan utama dengan materi meskipun kalimat berbeda.',
      },
    ];
  }
  return [
    {
      id: 'rub_concept',
      criterion: 'Pemahaman Konsep',
      maxPoints: adjustedConcept,
      description: 'Menunjukkan pemahaman konsep inti walaupun memakai bahasa sendiri.',
    },
    {
      id: 'rub_explain',
      criterion: 'Kelengkapan Penjelasan',
      maxPoints: explainPts,
      description: 'Alasan, langkah, atau contoh relevan disajikan dengan runtut.',
    },
    {
      id: 'rub_clarity',
      criterion: 'Kejelasan Bahasa',
      maxPoints: clarityPts,
      description: 'Kalimat mudah dipahami sesuai jenjang SD.',
    },
  ];
}

/**
 * Menilai satu soal dari 8 tipe soal.
 * INVARIAN KRITIS:
 * - Jawaban kosong WAJIB mendapat earnedWeight = 0 dan isCorrect = false.
 * - Soal uraian yang sudah dijawab TIDAK otomatis dinyatakan salah karena berbeda kata dengan kunci.
 */
export function evaluateSingleQuestion(
  question: AssessmentQuestionRecord,
  answer: StudentAnswerValue | undefined | null
): QuestionEvaluationResult {
  const maxWeight = Math.max(1, Number(question.weight) || 10);
  const answered = isAnswerProvided(question, answer);

  if (!answered || !answer) {
    return {
      questionId: question.questionId,
      type: question.type,
      chapterTitle: question.chapterTitle,
      subchapterTitle: question.subchapterTitle,
      answered: false,
      isCorrect: false,
      earnedWeight: 0,
      maxWeight,
      needsManualReview: false,
      essayStatus: 'auto',
      feedbackLabel: 'Belum dijawab (0 poin)',
    };
  }

  switch (question.type) {
    case 'multiple-choice':
    case 'image-based':
    case 'story-problem': {
      const expected = question.answerKey.correctIndex;
      const isCorrect = typeof expected === 'number' && answer.selectedIndex === expected;
      return {
        questionId: question.questionId,
        type: question.type,
        chapterTitle: question.chapterTitle,
        subchapterTitle: question.subchapterTitle,
        answered: true,
        isCorrect,
        earnedWeight: isCorrect ? maxWeight : 0,
        maxWeight,
        needsManualReview: false,
        essayStatus: 'auto',
        feedbackLabel: isCorrect ? 'Jawaban tepat!' : 'Belum tepat, pelajari pembahasannya ya.',
      };
    }

    case 'complex-multiple-choice': {
      const expectedList = Array.from(new Set(question.answerKey.correctIndices ?? [])).sort((a, b) => a - b);
      const chosenList = Array.from(new Set(answer.selectedIndices ?? [])).sort((a, b) => a - b);

      if (expectedList.length === 0 || chosenList.length === 0) {
        return {
          questionId: question.questionId,
          type: question.type,
          chapterTitle: question.chapterTitle,
          subchapterTitle: question.subchapterTitle,
          answered: chosenList.length > 0,
          isCorrect: false,
          earnedWeight: 0,
          maxWeight,
          needsManualReview: false,
          essayStatus: 'auto',
          feedbackLabel: 'Belum tepat.',
        };
      }

      const expectedSet = new Set(expectedList);
      const hasWrongPick = chosenList.some((idx) => !expectedSet.has(idx));
      const matchedCount = chosenList.filter((idx) => expectedSet.has(idx)).length;
      const isExact = !hasWrongPick && matchedCount === expectedList.length;

      if (isExact) {
        return {
          questionId: question.questionId,
          type: question.type,
          chapterTitle: question.chapterTitle,
          subchapterTitle: question.subchapterTitle,
          answered: true,
          isCorrect: true,
          earnedWeight: maxWeight,
          maxWeight,
          needsManualReview: false,
          essayStatus: 'auto',
          feedbackLabel: 'Semua pilihan benar berhasil ditemukan!',
        };
      }

      const partialWeight =
        !hasWrongPick && matchedCount > 0
          ? Math.round((matchedCount / expectedList.length) * maxWeight)
          : 0;

      return {
        questionId: question.questionId,
        type: question.type,
        chapterTitle: question.chapterTitle,
        subchapterTitle: question.subchapterTitle,
        answered: true,
        isCorrect: false,
        earnedWeight: partialWeight,
        maxWeight,
        needsManualReview: false,
        essayStatus: 'auto',
        feedbackLabel:
          partialWeight > 0
            ? `Sebagian pilihan tepat (${matchedCount}/${expectedList.length}).`
            : 'Ada pilihan yang kurang tepat. Periksa kembali semua pernyataan.',
      };
    }

    case 'true-false': {
      const isCorrect =
        typeof question.answerKey.correctBoolean === 'boolean' &&
        answer.booleanValue === question.answerKey.correctBoolean;
      return {
        questionId: question.questionId,
        type: question.type,
        chapterTitle: question.chapterTitle,
        subchapterTitle: question.subchapterTitle,
        answered: true,
        isCorrect,
        earnedWeight: isCorrect ? maxWeight : 0,
        maxWeight,
        needsManualReview: false,
        essayStatus: 'auto',
        feedbackLabel: isCorrect ? 'Tepat sekali!' : 'Pernyataan tersebut kebalikannya.',
      };
    }

    case 'short-answer': {
      const studentNorm = normalizeShortText(answer.textValue ?? '');
      const accepted = (question.answerKey.acceptedAnswers ?? [])
        .map(normalizeShortText)
        .filter((item) => item.length > 0);
      const isCorrect = studentNorm.length > 0 && accepted.includes(studentNorm);
      return {
        questionId: question.questionId,
        type: question.type,
        chapterTitle: question.chapterTitle,
        subchapterTitle: question.subchapterTitle,
        answered: true,
        isCorrect,
        earnedWeight: isCorrect ? maxWeight : 0,
        maxWeight,
        needsManualReview: false,
        essayStatus: 'auto',
        feedbackLabel: isCorrect ? 'Isian singkatmu benar!' : 'Isian belum sesuai dengan kunci jawaban.',
      };
    }

    case 'matching': {
      const expectedMap = question.answerKey.matchingMap ?? {};
      const expectedKeys = Object.keys(expectedMap);
      if (expectedKeys.length === 0) {
        return {
          questionId: question.questionId,
          type: question.type,
          chapterTitle: question.chapterTitle,
          subchapterTitle: question.subchapterTitle,
          answered: true,
          isCorrect: false,
          earnedWeight: 0,
          maxWeight,
          needsManualReview: false,
          essayStatus: 'auto',
          feedbackLabel: 'Kunci pasangan belum tersedia.',
        };
      }
      const studentMap = answer.matchingPairs ?? {};
      let matched = 0;
      for (const leftKey of expectedKeys) {
        const expectedRight = normalizeShortText(expectedMap[leftKey] ?? '');
        const chosenRight = normalizeShortText(studentMap[leftKey] ?? '');
        if (expectedRight.length > 0 && chosenRight === expectedRight) {
          matched += 1;
        }
      }
      const isCorrect = matched === expectedKeys.length;
      const earnedWeight = Math.round((matched / expectedKeys.length) * maxWeight);
      return {
        questionId: question.questionId,
        type: question.type,
        chapterTitle: question.chapterTitle,
        subchapterTitle: question.subchapterTitle,
        answered: true,
        isCorrect,
        earnedWeight,
        maxWeight,
        needsManualReview: false,
        essayStatus: 'auto',
        feedbackLabel: isCorrect
          ? 'Semua pasangan cocok dengan sempurna!'
          : `${matched} dari ${expectedKeys.length} pasangan cocok.`,
      };
    }

    case 'essay': {
      const cleaned = normalizeShortText(answer.essayText ?? '');
      const keywords = (question.answerKey.essayKeywords ?? [])
        .map(normalizeShortText)
        .filter((kw) => kw.length > 0);

      if (cleaned.length === 0) {
        return {
          questionId: question.questionId,
          type: question.type,
          chapterTitle: question.chapterTitle,
          subchapterTitle: question.subchapterTitle,
          answered: false,
          isCorrect: false,
          earnedWeight: 0,
          maxWeight,
          needsManualReview: false,
          essayStatus: 'auto',
          feedbackLabel: 'Belum dijawab (0 poin)',
        };
      }

      // Perbedaan kata TIDAK boleh otomatis membuat jawaban uraian salah;
      // skor kata kunci hanya sebagai acuan awal sebelum penilaian rubrik guru.
      let matchedKeywords = 0;
      for (const kw of keywords) {
        if (cleaned.includes(kw)) matchedKeywords += 1;
      }

      let ratio = 0;
      if (keywords.length > 0) {
        ratio = matchedKeywords / keywords.length;
        if (ratio === 0 && cleaned.length >= 15) {
          ratio = 0.5;
        }
      } else {
        ratio = cleaned.length >= 15 ? 0.8 : 0.5;
      }

      const earnedWeight = Math.min(maxWeight, Math.round(ratio * maxWeight));
      const isCorrect = ratio >= 0.6;
      return {
        questionId: question.questionId,
        type: question.type,
        chapterTitle: question.chapterTitle,
        subchapterTitle: question.subchapterTitle,
        answered: true,
        isCorrect,
        earnedWeight,
        maxWeight,
        needsManualReview: true,
        essayStatus: 'pending_review',
        feedbackLabel:
          matchedKeywords === keywords.length && keywords.length > 0
            ? 'Jawaban uraian memuat poin utama dan akan dikonfirmasi rubrik guru.'
            : 'Jawaban uraian tidak dinilai salah otomatis — menunggu penilaian rubrik guru.',
      };
    }
  }
}

/**
 * Mengelompokkan hasil penilaian per Bab & Subbab (Submateri).
 */
export function buildSubchapterScores(
  questions: AssessmentQuestionRecord[],
  results: QuestionEvaluationResult[]
): SubchapterScoreItem[] {
  const byKey = new Map<string, SubchapterScoreItem>();

  questions.forEach((q, idx) => {
    const r = results[idx];
    if (!r) return;
    const ch = (q.chapterTitle || 'Umum').trim();
    const sub = (q.subchapterTitle || 'Materi Inti').trim();
    const mapKey = `${ch}|||${sub}`;
    const existing = byKey.get(mapKey) ?? {
      chapterTitle: ch,
      subchapterTitle: sub,
      totalQuestions: 0,
      correctCount: 0,
      incorrectCount: 0,
      unansweredCount: 0,
      pendingEssayCount: 0,
      earnedWeight: 0,
      totalWeight: 0,
      score: 0,
    };

    existing.totalQuestions += 1;
    existing.earnedWeight += r.earnedWeight;
    existing.totalWeight += r.maxWeight;
    if (!r.answered) {
      existing.unansweredCount += 1;
    } else if (r.type === 'essay' && r.essayStatus === 'pending_review') {
      existing.pendingEssayCount += 1;
      if (r.isCorrect) existing.correctCount += 1;
    } else if (r.isCorrect) {
      existing.correctCount += 1;
    } else {
      existing.incorrectCount += 1;
    }

    byKey.set(mapKey, existing);
  });

  return Array.from(byKey.values()).map((item) => ({
    ...item,
    score: item.totalWeight > 0 ? Math.round((item.earnedWeight / item.totalWeight) * 100) : 0,
  }));
}

/**
 * Menghitung ringkasan hasil akhir kuis/evaluasi/ujian berdasarkan bobot nilai tiap soal.
 * Rumus objektif: Nilai = (Total bobot jawaban benar / Total bobot seluruh soal) × 100.
 */
export function evaluateAssessment(
  questions: AssessmentQuestionRecord[],
  answers: Record<string, StudentAnswerValue>,
  mode: AssessmentMode,
  _durationSeconds: number
): AssessmentEvaluationSummary {
  const results = questions.map((q) => evaluateSingleQuestion(q, answers[q.questionId]));
  const totalQuestions = questions.length;
  const answeredCount = results.filter((r) => r.answered).length;
  const unansweredCount = totalQuestions - answeredCount;
  const pendingEssayCount = results.filter(
    (r) => r.answered && r.type === 'essay' && r.essayStatus === 'pending_review'
  ).length;
  const incorrectCount = results.filter(
    (r) => r.answered && !(r.type === 'essay' && r.essayStatus === 'pending_review') && !r.isCorrect
  ).length;
  const correctCount = results.filter((r) => r.isCorrect).length;

  const totalWeight = results.reduce((sum, r) => sum + r.maxWeight, 0);
  const earnedWeight = results.reduce((sum, r) => sum + r.earnedWeight, 0);

  const objectiveResults = results.filter((r) => r.type !== 'essay');
  const objectiveTotalWeight = objectiveResults.reduce((sum, r) => sum + r.maxWeight, 0);
  const objectiveEarnedWeight = objectiveResults.reduce((sum, r) => sum + r.earnedWeight, 0);
  const objectiveScore =
    objectiveTotalWeight > 0 ? Math.round((objectiveEarnedWeight / objectiveTotalWeight) * 100) : 0;

  const score = totalWeight > 0 ? Math.round((earnedWeight / totalWeight) * 100) : 0;
  const accuracyPercent = totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;
  const needsManualReview = results.some((r) => r.needsManualReview);
  const reviewStatus: AssessmentReviewStatus = pendingEssayCount > 0 ? 'pending_review' : 'auto_graded';
  const subchapterScores = buildSubchapterScores(questions, results);

  let starsEarned = 0;
  if (score >= 90) starsEarned = 3;
  else if (score >= 70) starsEarned = 2;
  else if (score >= 40) starsEarned = 1;

  const predicate = getPredicateFromScore(score);

  const modeMeta = ASSESSMENT_MODE_META[mode];
  const baseXp = answeredCount > 0 ? Math.round(score * 1.1 + correctCount * 10) : 0;
  const xpEarned = Math.round(baseXp * modeMeta.xpMultiplier);

  return {
    totalQuestions,
    answeredCount,
    unansweredCount,
    correctCount,
    incorrectCount,
    pendingEssayCount,
    earnedWeight,
    totalWeight,
    objectiveEarnedWeight,
    objectiveTotalWeight,
    objectiveScore,
    accuracyPercent,
    score,
    starsEarned,
    xpEarned,
    predicate,
    needsManualReview,
    reviewStatus,
    subchapterScores,
    results,
  };
}

/**
 * INVARIAN KRITIS: Jangan pernah menampilkan kunci jawaban sebelum ujian/kuis/evaluasi selesai.
 * Hanya mode `latihan` yang boleh menampilkan feedback/pembahasan per soal setelah diperiksa.
 */
export function shouldRevealAnswerKey(params: {
  mode: AssessmentMode;
  isFinished: boolean;
  resultPolicy: ExamResultPolicy;
  isCheckedInPractice?: boolean;
}): boolean {
  const { mode, isFinished, resultPolicy, isCheckedInPractice = false } = params;
  if (!isFinished) {
    return mode === 'latihan' && isCheckedInPractice;
  }
  if (mode === 'latihan' || mode === 'kuis') {
    return true;
  }
  return resultPolicy === 'score-and-review';
}

/**
 * Menentukan apakah nilai akhir langsung ditampilkan saat selesai sesuai aturan guru.
 */
export function shouldRevealScore(params: {
  mode: AssessmentMode;
  isFinished: boolean;
  resultPolicy: ExamResultPolicy;
}): boolean {
  const { mode, isFinished, resultPolicy } = params;
  if (!isFinished) return false;
  if (mode === 'latihan' || mode === 'kuis') return true;
  return resultPolicy !== 'teacher-release';
}

/**
 * Mengembalikan pengaturan timer aktif berdasarkan mode pengerjaan (Evaluasi vs Ujian)
 * yang diatur oleh Guru atau Admin.
 */
export function getModeTimerSettings(
  mode: AssessmentMode,
  policy: ExamPolicyConfig
): { timerEnabled: boolean; timerMinutes: number } {
  if (mode === 'ujian') {
    return {
      timerEnabled: Boolean(policy.timerEnabled),
      timerMinutes: Math.max(1, Math.min(120, Math.round(policy.timerMinutes || 30))),
    };
  }
  if (mode === 'evaluasi') {
    const enabled =
      typeof policy.evalTimerEnabled === 'boolean' ? policy.evalTimerEnabled : Boolean(policy.timerEnabled);
    const rawMins =
      typeof policy.evalTimerMinutes === 'number' && Number.isFinite(policy.evalTimerMinutes)
        ? policy.evalTimerMinutes
        : policy.timerMinutes || 15;
    return {
      timerEnabled: enabled,
      timerMinutes: Math.max(1, Math.min(120, Math.round(rawMins))),
    };
  }
  return { timerEnabled: false, timerMinutes: 0 };
}

/**
 * Memeriksa apakah sesi pengerjaan yang terputus boleh dilanjutkan kembali.
 */
export function canResumeSession(
  session: AssessmentSessionRecord | null | undefined,
  policy: ExamPolicyConfig
): boolean {
  if (!session) return false;
  if (session.status !== 'in_progress') return false;
  if (session.mode === 'ujian' || session.mode === 'evaluasi') {
    if (!policy.allowResumeOnDisconnect || !session.allowResume) return false;
    const modeTimer = getModeTimerSettings(session.mode, policy);
    if (modeTimer.timerEnabled && session.remainingSeconds <= 0) return false;
  }
  return true;
}

/**
 * Format hitung mundur ujian menjadi MM:SS.
 */
export function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function computeQuestionAccessKeys(grade: number, published: boolean): string[] {
  return published ? [`PUB_G${grade}_ALL`] : [`DRAFT_G${grade}`];
}

export function generateQuestionId(
  subjectId: string,
  grade: number,
  type: AssessmentQuestionType
): string {
  const typeSlug = type.replace(/[^a-z0-9]/g, '').slice(0, 8);
  const rand = Math.random().toString(36).slice(2, 7);
  return `q_${subjectId.replace(/[^a-z0-9]/g, '')}_g${grade}_${typeSlug}_${Date.now().toString(36)}_${rand}`;
}

export function validateAssessmentQuestionInput(input: AssessmentQuestionInput): {
  valid: boolean;
  errors: Record<string, string>;
} {
  const errors: Record<string, string> = {};

  if (!input.subjectId) errors.subjectId = 'Pilih mata pelajaran.';
  if (!Number.isInteger(input.grade) || input.grade < 1 || input.grade > 6) {
    errors.grade = 'Kelas harus antara Kelas 1 sampai Kelas 6.';
  }
  if (!input.chapterTitle || input.chapterTitle.trim().length < 2) {
    errors.chapterTitle = 'Nama bab minimal 2 karakter.';
  }
  if (!input.subchapterTitle || input.subchapterTitle.trim().length < 2) {
    errors.subchapterTitle = 'Nama subbab minimal 2 karakter.';
  }
  if (!input.question || input.question.trim().length < 5) {
    errors.question = 'Pertanyaan minimal 5 karakter.';
  }
  if (!input.explanation || input.explanation.trim().length < 4) {
    errors.explanation = 'Pembahasan wajib diisi minimal 4 karakter.';
  }
  if (!Number.isFinite(input.weight) || input.weight < 1 || input.weight > 100) {
    errors.weight = 'Bobot nilai harus antara 1 sampai 100.';
  }

  if (
    input.type === 'multiple-choice' ||
    input.type === 'image-based' ||
    input.type === 'story-problem'
  ) {
    const cleanOpts = input.options.map((o) => o.trim()).filter(Boolean);
    if (cleanOpts.length < 2) {
      errors.options = 'Sediakan minimal 2 pilihan jawaban.';
    }
    const idx = input.answerKey.correctIndex;
    if (typeof idx !== 'number' || idx < 0 || idx >= cleanOpts.length) {
      errors.answerKey = 'Pilih kunci jawaban yang sesuai pilihan.';
    }
  } else if (input.type === 'complex-multiple-choice') {
    const cleanOpts = input.options.map((o) => o.trim()).filter(Boolean);
    if (cleanOpts.length < 3) {
      errors.options = 'Pilihan ganda kompleks memerlukan minimal 3 pilihan.';
    }
    const indices = input.answerKey.correctIndices ?? [];
    if (indices.length < 1) {
      errors.answerKey = 'Pilih minimal 1 jawaban benar untuk pilihan ganda kompleks.';
    }
  } else if (input.type === 'true-false') {
    if (typeof input.answerKey.correctBoolean !== 'boolean') {
      errors.answerKey = 'Tentukan kunci jawaban Benar atau Salah.';
    }
  } else if (input.type === 'short-answer') {
    const accepted = (input.answerKey.acceptedAnswers ?? []).map((a) => a.trim()).filter(Boolean);
    if (accepted.length === 0) {
      errors.answerKey = 'Masukkan minimal 1 kunci jawaban isian singkat.';
    }
  } else if (input.type === 'matching') {
    const left = input.matchingLeft.map((i) => i.trim()).filter(Boolean);
    const right = input.matchingRight.map((i) => i.trim()).filter(Boolean);
    if (left.length < 2 || right.length < 2) {
      errors.options = 'Sediakan minimal 2 pasangan untuk soal menjodohkan.';
    }
    const mapSize = Object.keys(input.answerKey.matchingMap ?? {}).length;
    if (mapSize < 2) {
      errors.answerKey = 'Lengkapi kunci pasangan menjodohkan.';
    }
  } else if (input.type === 'essay') {
    const keywords = (input.answerKey.essayKeywords ?? []).map((k) => k.trim()).filter(Boolean);
    if (keywords.length === 0) {
      errors.answerKey = 'Masukkan minimal 1 kata kunci penilaian uraian.';
    }
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export function mergeAssessmentQuestions(
  catalog: AssessmentQuestionRecord[],
  cloud: AssessmentQuestionRecord[],
  deletedIds: string[] = []
): AssessmentQuestionRecord[] {
  const deleted = new Set(deletedIds);
  const byId = new Map<string, AssessmentQuestionRecord>();

  // Put cloud / parent-uploaded questions FIRST (newest updatedAtMs first)
  // so newly uploaded questions immediately appear at the top of Bank Soal and Latihan & Evaluasi.
  const sortedCloud = [...cloud].sort((a, b) => (b.updatedAtMs ?? 0) - (a.updatedAtMs ?? 0));
  for (const q of sortedCloud) {
    if (!deleted.has(q.questionId)) {
      byId.set(q.questionId, q);
    }
  }
  for (const q of catalog) {
    if (!deleted.has(q.questionId) && !byId.has(q.questionId)) {
      byId.set(q.questionId, q);
    }
  }

  return Array.from(byId.values());
}

export function filterQuestionsForStudent(
  allQuestions: AssessmentQuestionRecord[],
  params: { subjectId: string; grade: number }
): AssessmentQuestionRecord[] {
  const prioritizeCloud = (list: AssessmentQuestionRecord[]) =>
    [...list].sort((a, b) => {
      const aCloud = a.source === 'cloud' ? 1 : 0;
      const bCloud = b.source === 'cloud' ? 1 : 0;
      if (aCloud !== bCloud) return bCloud - aCloud;
      if (aCloud === 1 && bCloud === 1) return (b.updatedAtMs ?? 0) - (a.updatedAtMs ?? 0);
      return 0;
    });

  const exact = prioritizeCloud(
    allQuestions.filter(
      (q) => q.published && q.subjectId === params.subjectId && q.grade === params.grade
    )
  );
  if (exact.length >= 4) return exact;
  // Fallback: if subject has fewer than 4 questions for this exact grade, include other published questions of same subject closest to grade
  const sameSubject = allQuestions
    .filter((q) => q.published && q.subjectId === params.subjectId)
    .sort((a, b) => {
      const aCloud = a.source === 'cloud' ? 1 : 0;
      const bCloud = b.source === 'cloud' ? 1 : 0;
      if (aCloud !== bCloud) return bCloud - aCloud;
      return Math.abs(a.grade - params.grade) - Math.abs(b.grade - params.grade);
    });
  return exact.length > 0
    ? [...exact, ...sameSubject.filter((q) => !exact.some((e) => e.questionId === q.questionId)).slice(0, Math.max(0, 8 - exact.length))]
    : sameSubject.slice(0, 8);
}

/**
 * Mengubah kunci jawaban menjadi teks yang mudah dipahami anak pada layar pembahasan.
 */
export function formatAnswerKeyDisplay(question: AssessmentQuestionRecord): string {
  switch (question.type) {
    case 'multiple-choice':
    case 'image-based':
    case 'story-problem': {
      const idx = question.answerKey.correctIndex ?? 0;
      const letter = String.fromCharCode(65 + idx);
      return `${letter}. ${question.options[idx] ?? '-'}`;
    }
    case 'complex-multiple-choice': {
      const indices = question.answerKey.correctIndices ?? [];
      return indices
        .map((idx) => `${String.fromCharCode(65 + idx)}. ${question.options[idx] ?? ''}`)
        .join(' • ');
    }
    case 'true-false':
      return question.answerKey.correctBoolean ? 'Benar' : 'Salah';
    case 'short-answer':
      return (question.answerKey.acceptedAnswers ?? []).join(' / ');
    case 'matching': {
      const map = question.answerKey.matchingMap ?? {};
      return Object.entries(map)
        .map(([k, v]) => `${k} → ${v}`)
        .join(' • ');
    }
    case 'essay':
      return (
        question.answerKey.sampleEssayAnswer ||
        `Kata kunci: ${(question.answerKey.essayKeywords ?? []).join(', ')}`
      );
  }
}

export function formatStudentAnswerDisplay(
  question: AssessmentQuestionRecord,
  answer: StudentAnswerValue | undefined
): string {
  if (!isAnswerProvided(question, answer) || !answer) {
    return 'Tidak dijawab (Kosong)';
  }
  switch (question.type) {
    case 'multiple-choice':
    case 'image-based':
    case 'story-problem': {
      const idx = answer.selectedIndex ?? 0;
      return `${String.fromCharCode(65 + idx)}. ${question.options[idx] ?? '-'}`;
    }
    case 'complex-multiple-choice': {
      const indices = [...(answer.selectedIndices ?? [])].sort((a, b) => a - b);
      return indices
        .map((idx) => `${String.fromCharCode(65 + idx)}. ${question.options[idx] ?? ''}`)
        .join(' • ');
    }
    case 'true-false':
      return answer.booleanValue ? 'Benar' : 'Salah';
    case 'short-answer':
      return (answer.textValue ?? '').trim();
    case 'matching': {
      const entries = Object.entries(answer.matchingPairs ?? {}).filter(([, v]) => v.trim().length > 0);
      return entries.map(([k, v]) => `${k} → ${v}`).join(' • ');
    }
    case 'essay':
      return (answer.essayText ?? '').trim();
  }
}

/**
 * Menghasilkan ID sesi ujian unik untuk setiap percobaan baru.
 * Digunakan juga sebagai ID dokumen assessment_results untuk mencegah nilai ganda.
 */
export function createAttemptSessionId(
  studentId: string,
  subjectId: string,
  grade: number,
  mode: AssessmentMode,
  nowMs = Date.now()
): string {
  const safeStudent = studentId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 14) || 'stu';
  const safeSubject = subjectId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 10) || 'subj';
  const rand = Math.random().toString(36).slice(2, 7);
  return `sess_${safeStudent}_${safeSubject}_g${grade}_${mode}_${nowMs.toString(36)}_${rand}`;
}

export function hasDuplicateResultForSession(
  existingResults: Array<Pick<AssessmentResultRecord, 'resultId' | 'sessionId'>>,
  sessionId: string
): boolean {
  const target = sessionId.trim();
  if (!target) return false;
  return existingResults.some((item) => item.sessionId === target || item.resultId === target);
}

/**
 * Membangun dokumen assessment_results yang deterministik (resultId === sessionId).
 */
export function buildAssessmentResultRecord(params: {
  sessionId: string;
  studentId: string;
  studentName: string;
  classCode: string;
  subjectId: string;
  subjectName: string;
  grade: number;
  chapterTitle: string;
  mode: AssessmentMode;
  resultPolicy: ExamResultPolicy;
  durationSeconds: number;
  questions: AssessmentQuestionRecord[];
  answers: Record<string, StudentAnswerValue>;
  summary: AssessmentEvaluationSummary;
  nowMs?: number;
}): AssessmentResultRecord {
  const nowMs = params.nowMs ?? Date.now();
  const safeId = params.sessionId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const subchapterTitles = Array.from(
    new Set(params.questions.map((q) => (q.subchapterTitle || 'Materi Inti').trim()))
  ).slice(0, 30);

  return {
    resultId: safeId,
    sessionId: safeId,
    studentId: params.studentId,
    studentName: (params.studentName || 'Siswa Smart Kids').trim().slice(0, 80),
    classCode: /^[1-6][A-Z]$/.test(params.classCode) ? params.classCode : `${params.grade}A`,
    subjectId: params.subjectId,
    subjectName: params.subjectName.trim().slice(0, 80),
    grade: Math.max(1, Math.min(6, Math.round(params.grade))),
    chapterTitle: (params.chapterTitle || params.questions[0]?.chapterTitle || 'Evaluasi Terpadu').trim().slice(0, 120),
    subchapterTitles,
    mode: params.mode,
    resultPolicy: params.resultPolicy,
    totalQuestions: params.summary.totalQuestions,
    answeredCount: params.summary.answeredCount,
    correctCount: params.summary.correctCount,
    incorrectCount: params.summary.incorrectCount,
    unansweredCount: params.summary.unansweredCount,
    pendingEssayCount: params.summary.pendingEssayCount,
    earnedWeight: params.summary.earnedWeight,
    totalWeight: params.summary.totalWeight,
    objectiveEarnedWeight: params.summary.objectiveEarnedWeight,
    objectiveTotalWeight: params.summary.objectiveTotalWeight,
    objectiveScore: params.summary.objectiveScore,
    finalScore: params.summary.score,
    accuracyPercent: params.summary.accuracyPercent,
    predicate: params.summary.predicate,
    durationSeconds: Math.max(0, Math.min(14400, Math.round(params.durationSeconds))),
    subchapterScores: params.summary.subchapterScores,
    answers: params.answers,
    reviewStatus: params.summary.reviewStatus,
    createdAtMs: nowMs,
    updatedAtMs: nowMs,
  };
}

/**
 * Menerapkan penilaian rubrik uraian dari guru dan menghitung ulang nilai akhir & nilai per submateri
 * tanpa mengubah identitas, durasi, maupun skor objektif.
 */
export function applyTeacherRubricGrades(params: {
  result: AssessmentResultRecord;
  questions: AssessmentQuestionRecord[];
  essayGrades: Record<string, EssayRubricGradeEntry>;
  reviewerName: string;
  teacherFeedback?: string;
  nowMs?: number;
}): AssessmentResultRecord {
  const { result, questions, reviewerName, teacherFeedback = '', nowMs = Date.now() } = params;
  const relevantQuestions = questions.filter((q) => Object.prototype.hasOwnProperty.call(result.answers, q.questionId) || result.subchapterScores.some((s) => s.subchapterTitle === q.subchapterTitle));
  const questionById = new Map<string, AssessmentQuestionRecord>();
  for (const q of questions) {
    questionById.set(q.questionId, q);
  }

  let essayEarnedTotal = 0;
  let essayMaxTotal = 0;
  let essayCorrectCount = 0;
  let gradedEssayCount = 0;
  const sanitizedGrades: Record<string, EssayRubricGradeEntry> = {};

  for (const [qId, entry] of Object.entries(params.essayGrades)) {
    const q = questionById.get(qId);
    const rubric = q ? getEffectiveEssayRubric(q) : [];
    const safeRubricScores: Record<string, number> = {};
    let awarded = 0;
    let maxPts = 0;

    if (rubric.length > 0) {
      for (const crit of rubric) {
        const raw = Number(entry.rubricScores?.[crit.id] ?? 0);
        const clamped = Math.max(0, Math.min(crit.maxPoints, Math.round(raw)));
        safeRubricScores[crit.id] = clamped;
        awarded += clamped;
        maxPts += crit.maxPoints;
      }
    } else {
      maxPts = Math.max(1, Math.round(entry.maxPoints || 10));
      awarded = Math.max(0, Math.min(maxPts, Math.round(entry.awardedPoints || 0)));
    }

    sanitizedGrades[qId] = {
      rubricScores: safeRubricScores,
      awardedPoints: awarded,
      maxPoints: maxPts,
      comment: (entry.comment || '').trim().slice(0, 400),
    };
    essayEarnedTotal += awarded;
    essayMaxTotal += maxPts;
    gradedEssayCount += 1;
    if (maxPts > 0 && awarded / maxPts >= 0.6) {
      essayCorrectCount += 1;
    }
  }

  const totalWeight = Math.max(1, result.totalWeight);
  const effectiveEarned = Math.min(
    totalWeight,
    Math.max(0, Math.round(result.objectiveEarnedWeight + essayEarnedTotal))
  );
  const finalScore = Math.round((effectiveEarned / totalWeight) * 100);
  const objectiveCorrectCount = Math.max(
    0,
    result.totalQuestions - result.unansweredCount - result.incorrectCount - gradedEssayCount
  );
  const updatedCorrectCount = Math.min(result.totalQuestions, objectiveCorrectCount + essayCorrectCount);
  const accuracyPercent =
    result.totalQuestions > 0 ? Math.round((updatedCorrectCount / result.totalQuestions) * 100) : 0;

  // Hitung ulang nilai tiap submateri jika soal uraian ada di daftar pertanyaan
  const updatedSubchapters: SubchapterScoreItem[] = result.subchapterScores.map((sub) => {
    const matchingEssays = relevantQuestions.filter(
      (q) =>
        q.type === 'essay' &&
        q.chapterTitle === sub.chapterTitle &&
        q.subchapterTitle === sub.subchapterTitle &&
        sanitizedGrades[q.questionId]
    );
    if (matchingEssays.length === 0) return sub;

    let subEarnedDelta = 0;
    let remainingPending = sub.pendingEssayCount;
    for (const q of matchingEssays) {
      const prevEval = evaluateSingleQuestion(q, result.answers[q.questionId]);
      const graded = sanitizedGrades[q.questionId];
      subEarnedDelta += graded.awardedPoints - prevEval.earnedWeight;
      remainingPending = Math.max(0, remainingPending - 1);
    }
    const nextEarned = Math.max(0, Math.min(sub.totalWeight, sub.earnedWeight + subEarnedDelta));
    return {
      ...sub,
      earnedWeight: nextEarned,
      pendingEssayCount: remainingPending,
      score: sub.totalWeight > 0 ? Math.round((nextEarned / sub.totalWeight) * 100) : 0,
    };
  });

  // Fallback jika daftar pertanyaan asli tidak lengkap saat rekalkulasi
  void essayMaxTotal;

  return {
    ...result,
    earnedWeight: effectiveEarned,
    finalScore,
    correctCount: updatedCorrectCount,
    accuracyPercent,
    pendingEssayCount: 0,
    predicate: getPredicateFromScore(finalScore),
    subchapterScores: updatedSubchapters,
    essayGrades: sanitizedGrades,
    reviewStatus: 'graded',
    reviewedBy: reviewerName.trim().slice(0, 80) || 'Guru Smart Kids',
    reviewedAtMs: nowMs,
    teacherFeedback: teacherFeedback.trim().slice(0, 600),
    updatedAtMs: nowMs,
  };
}

export interface AssessmentResultFilters {
  subjectId: string;
  chapterTitle: string;
  subchapterTitle: string;
  dateFilter: 'all' | 'today' | '7d' | '30d' | string;
  mode: 'all' | AssessmentMode;
}

export function formatLocalDateKey(ms: number): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatDurationLabel(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  if (mins === 0) return `${secs} dtk`;
  if (secs === 0) return `${mins} mnt`;
  return `${mins} mnt ${secs} dtk`;
}

/**
 * Filter riwayat nilai berdasarkan 5 dimensi: Mata pelajaran, Bab, Subbab, Tanggal, dan Jenis evaluasi.
 */
export function filterAssessmentResults(
  results: AssessmentResultRecord[],
  filters: AssessmentResultFilters,
  nowMs = Date.now()
): AssessmentResultRecord[] {
  const todayKey = formatLocalDateKey(nowMs);
  return results.filter((item) => {
    if (filters.subjectId && filters.subjectId !== 'all' && item.subjectId !== filters.subjectId) {
      return false;
    }
    if (
      filters.chapterTitle &&
      filters.chapterTitle !== 'all' &&
      item.chapterTitle !== filters.chapterTitle &&
      !item.subchapterScores.some((s) => s.chapterTitle === filters.chapterTitle)
    ) {
      return false;
    }
    if (
      filters.subchapterTitle &&
      filters.subchapterTitle !== 'all' &&
      !item.subchapterTitles.includes(filters.subchapterTitle) &&
      !item.subchapterScores.some((s) => s.subchapterTitle === filters.subchapterTitle)
    ) {
      return false;
    }
    if (filters.mode && filters.mode !== 'all' && item.mode !== filters.mode) {
      return false;
    }
    if (filters.dateFilter && filters.dateFilter !== 'all') {
      const itemDateKey = formatLocalDateKey(item.createdAtMs);
      if (filters.dateFilter === 'today') {
        if (itemDateKey !== todayKey) return false;
      } else if (filters.dateFilter === '7d') {
        if (nowMs - item.createdAtMs > 7 * 24 * 60 * 60 * 1000) return false;
      } else if (filters.dateFilter === '30d') {
        if (nowMs - item.createdAtMs > 30 * 24 * 60 * 60 * 1000) return false;
      } else if (/^\d{4}-\d{2}-\d{2}$/.test(filters.dateFilter)) {
        if (itemDateKey !== filters.dateFilter) return false;
      }
    }
    return true;
  });
}

export interface ScoreTrendPoint {
  id: string;
  label: string;
  fullDate: string;
  score: number;
  subjectName: string;
  modeTitle: string;
  reviewStatus: AssessmentReviewStatus;
}

export function buildScoreTrendSeries(results: AssessmentResultRecord[]): ScoreTrendPoint[] {
  const sorted = [...results].sort((a, b) => a.createdAtMs - b.createdAtMs);
  return sorted.map((item) => {
    const d = new Date(item.createdAtMs);
    const shortDate = `${d.getDate()}/${d.getMonth() + 1}`;
    const fullDate = d.toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
    return {
      id: item.resultId,
      label: shortDate,
      fullDate,
      score: Math.max(0, Math.min(100, Math.round(item.finalScore))),
      subjectName: item.subjectName,
      modeTitle: ASSESSMENT_MODE_META[item.mode].title,
      reviewStatus: item.reviewStatus,
    };
  });
}

export function aggregateSubchapterScoresAcrossResults(
  results: AssessmentResultRecord[]
): SubchapterScoreItem[] {
  const map = new Map<string, SubchapterScoreItem>();
  for (const res of results) {
    for (const sub of res.subchapterScores) {
      const key = `${sub.chapterTitle}|||${sub.subchapterTitle}`;
      const prev = map.get(key) ?? {
        chapterTitle: sub.chapterTitle,
        subchapterTitle: sub.subchapterTitle,
        totalQuestions: 0,
        correctCount: 0,
        incorrectCount: 0,
        unansweredCount: 0,
        pendingEssayCount: 0,
        earnedWeight: 0,
        totalWeight: 0,
        score: 0,
      };
      prev.totalQuestions += sub.totalQuestions;
      prev.correctCount += sub.correctCount;
      prev.incorrectCount += sub.incorrectCount;
      prev.unansweredCount += sub.unansweredCount;
      prev.pendingEssayCount += sub.pendingEssayCount;
      prev.earnedWeight += sub.earnedWeight;
      prev.totalWeight += sub.totalWeight;
      map.set(key, prev);
    }
  }
  return Array.from(map.values())
    .map((item) => ({
      ...item,
      score: item.totalWeight > 0 ? Math.round((item.earnedWeight / item.totalWeight) * 100) : 0,
    }))
    .sort((a, b) => b.totalQuestions - a.totalQuestions);
}
