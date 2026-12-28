import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  CloudUpload,
  Edit3,
  FileText,
  FileUp,
  Filter,
  Image as ImageIcon,
  PlusCircle,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  ASSESSMENT_MODE_META,
  DIFFICULTY_LABELS,
  EXAM_RESULT_POLICY_LABELS,
  QUESTION_TYPE_LABELS,
  applyTeacherRubricGrades,
  formatAnswerKeyDisplay,
  formatDurationLabel,
  getEffectiveEssayRubric,
  validateAssessmentQuestionInput,
} from '../core/assessmentEngine';
import { extractAllowedGradesFromClasses } from '../core/materialEngine';
import { getEffectiveExamPolicy } from '../core/questionBankCatalog';
import type {
  AssessmentAnswerKey,
  AssessmentDifficulty,
  AssessmentQuestionInput,
  AssessmentQuestionRecord,
  AssessmentQuestionType,
  AssessmentResultRecord,
  AssessmentSubmissionRecord,
  EssayRubricGradeEntry,
  EssayRubricItem,
  ExamPolicyConfig,
  ExamResultPolicy,
  SubjectData,
  UploadedFileRecord,
  UserRole,
} from '../types/app';
import {
  isCloudImageReference,
  questionUploadService,
} from '../services/questionUploadService';
import { QuestionFileImportPanel } from '../components/banksoal/QuestionFileImportPanel';
import { QuestionImagePreview } from '../components/banksoal/QuestionImagePreview';
import { GameButton } from '../components/ui/GameButton';
import { GameCard } from '../components/ui/GameCard';

interface QuestionBankPageProps {
  role: UserRole;
  assignedClasses: string[];
  subjects: SubjectData[];
  questions: AssessmentQuestionRecord[];
  examPolicies: Record<string, ExamPolicyConfig>;
  submissions: AssessmentSubmissionRecord[];
  assessmentResults?: AssessmentResultRecord[];
  uploadedFiles?: UploadedFileRecord[];
  actorUid?: string;
  actorName: string;
  linkedChildGrade?: number;
  linkedChildName?: string;
  onSaveQuestion: (params: {
    questionId?: string;
    input: AssessmentQuestionInput;
  }) => Promise<{ ok: boolean; message: string }>;
  onDeleteQuestion: (questionId: string) => Promise<{ ok: boolean; message: string }>;
  onDeleteAllQuestions?: () => Promise<{ ok: boolean; message: string }>;
  onSavePolicy: (policy: ExamPolicyConfig) => Promise<{ ok: boolean; message: string }>;
  onGradeEssayResult?: (updated: AssessmentResultRecord) => Promise<{ ok: boolean; message: string }>;
  onSeedQuestions: () => Promise<{ ok: boolean; message: string }>;
  onSaveUploadedFile?: (
    record: UploadedFileRecord
  ) => Promise<{ ok: boolean; syncedToCloud?: boolean; message: string }>;
  onDeleteUploadedFile?: (fileId: string) => Promise<{ ok: boolean; message: string }>;
}

const ALL_TYPES: AssessmentQuestionType[] = [
  'multiple-choice',
  'complex-multiple-choice',
  'true-false',
  'short-answer',
  'matching',
  'essay',
  'image-based',
  'story-problem',
];

function createEmptyForm(subjectId: string, grade: number): AssessmentQuestionInput {
  return {
    subjectId,
    grade,
    chapterTitle: 'Bab 1: Pemahaman Konsep',
    subchapterTitle: 'Latihan Inti',
    type: 'multiple-choice',
    difficulty: 'mudah',
    weight: 10,
    question: '',
    storyContext: '',
    imageKey: '',
    options: ['Pilihan A', 'Pilihan B', 'Pilihan C', 'Pilihan D'],
    matchingLeft: ['Pernyataan 1', 'Pernyataan 2'],
    matchingRight: ['Pasangan 1', 'Pasangan 2'],
    answerKey: { correctIndex: 0 },
    explanation: '',
    published: true,
  };
}

export function QuestionBankPage({
  role,
  assignedClasses,
  subjects,
  questions,
  examPolicies,
  submissions,
  assessmentResults = [],
  uploadedFiles = [],
  actorUid = 'teacher',
  actorName,
  linkedChildGrade,
  linkedChildName,
  onSaveQuestion,
  onDeleteQuestion,
  onDeleteAllQuestions,
  onSavePolicy,
  onGradeEssayResult,
  onSeedQuestions,
  onSaveUploadedFile,
  onDeleteUploadedFile,
}: QuestionBankPageProps) {
  const allowedGrades = useMemo(() => {
    if (role !== 'student') return [1, 2, 3, 4, 5, 6];
    const parsed = extractAllowedGradesFromClasses(assignedClasses);
    return parsed.length > 0 ? parsed : [4];
  }, [role, assignedClasses]);

  const [activeTab, setActiveTab] = useState<'bank' | 'import' | 'policy'>('import');
  const [filterSubject, setFilterSubject] = useState<string>('all');
  const [filterGrade, setFilterGrade] = useState<number>(0);
  const [filterType, setFilterType] = useState<string>('all');

  const preferredGrade =
    typeof linkedChildGrade === 'number' && allowedGrades.includes(linkedChildGrade)
      ? linkedChildGrade
      : allowedGrades[0] ?? 4;
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<AssessmentQuestionInput>(() =>
    createEmptyForm(subjects[0]?.id ?? 'matematika', preferredGrade)
  );
  const [shortAnswerText, setShortAnswerText] = useState('');
  const [essayKeywordsText, setEssayKeywordsText] = useState('');
  const [essaySampleText, setEssaySampleText] = useState('');
  const [essayRubricDraft, setEssayRubricDraft] = useState<EssayRubricItem[]>([]);
  const [formError, setFormError] = useState('');
  const [feedbackBanner, setFeedbackBanner] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isSyncingChildGrade, setIsSyncingChildGrade] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [showDeleteAllModal, setShowDeleteAllModal] = useState(false);
  const [deleteAllConfirmed, setDeleteAllConfirmed] = useState(false);
  const [isDeletingAll, setIsDeletingAll] = useState(false);
  const [isUploadingFormImage, setIsUploadingFormImage] = useState(false);
  const [formImageProgress, setFormImageProgress] = useState(0);
  const [formImageError, setFormImageError] = useState('');

  // Tahap 7: Teacher essay rubric grading modal state
  const [gradingResult, setGradingResult] = useState<AssessmentResultRecord | null>(null);
  const [rubricGradesDraft, setRubricGradesDraft] = useState<Record<string, EssayRubricGradeEntry>>({});
  const [gradingFeedback, setGradingFeedback] = useState('');
  const [gradingStatusMsg, setGradingStatusMsg] = useState('');
  const [isSavingGrade, setIsSavingGrade] = useState(false);

  // Policy tab state
  const [policySubjectId, setPolicySubjectId] = useState<string>(subjects[0]?.id ?? 'matematika');
  const [policyGrade, setPolicyGrade] = useState<number>(preferredGrade);
  const currentEffectivePolicy = useMemo(
    () => getEffectiveExamPolicy(examPolicies, policySubjectId, policyGrade),
    [examPolicies, policySubjectId, policyGrade]
  );
  const [policyDraft, setPolicyDraft] = useState<ExamPolicyConfig>(currentEffectivePolicy);
  const [policyFeedback, setPolicyFeedback] = useState('');

  useEffect(() => {
    setPolicyDraft(currentEffectivePolicy);
  }, [currentEffectivePolicy]);

  const handlePolicyTargetChange = (nextSubjectId: string, nextGrade: number) => {
    setPolicySubjectId(nextSubjectId);
    setPolicyGrade(nextGrade);
    setPolicyDraft(getEffectiveExamPolicy(examPolicies, nextSubjectId, nextGrade));
    setPolicyFeedback('');
  };

  const scopedQuestions = useMemo(() => {
    return questions.filter((q) => {
      if (!allowedGrades.includes(q.grade)) return false;
      if (filterSubject !== 'all' && q.subjectId !== filterSubject) return false;
      if (filterGrade !== 0 && q.grade !== filterGrade) return false;
      if (filterType !== 'all' && q.type !== filterType) return false;
      return true;
    });
  }, [questions, allowedGrades, filterSubject, filterGrade, filterType]);

  const pendingEssayCount = useMemo(
    () => assessmentResults.filter((r) => r.pendingEssayCount > 0 || r.reviewStatus === 'pending_review').length,
    [assessmentResults]
  );
  const totalResultsCount = assessmentResults.length > 0 ? assessmentResults.length : submissions.length;
  const hasActiveFilter = filterSubject !== 'all' || filterGrade !== 0 || filterType !== 'all';

  const mismatchedUploadedQuestions = useMemo(() => {
    if (role !== 'parent' || typeof linkedChildGrade !== 'number') return [];
    return questions.filter(
      (q) =>
        q.source === 'cloud' &&
        q.authorId === actorUid &&
        (q.grade !== linkedChildGrade || !q.published)
    );
  }, [role, linkedChildGrade, questions, actorUid]);

  const handleSyncUploadedQuestionsToChildGrade = async () => {
    if (typeof linkedChildGrade !== 'number' || mismatchedUploadedQuestions.length === 0) return;
    setIsSyncingChildGrade(true);
    let updated = 0;
    try {
      for (const q of mismatchedUploadedQuestions) {
        const res = await onSaveQuestion({
          questionId: q.questionId,
          input: {
            subjectId: q.subjectId,
            grade: linkedChildGrade,
            chapterTitle: q.chapterTitle,
            subchapterTitle: q.subchapterTitle,
            type: q.type,
            difficulty: q.difficulty,
            weight: q.weight,
            question: q.question,
            storyContext: q.storyContext,
            imageKey: q.imageKey,
            ...(q.imageSource ? { imageSource: q.imageSource } : {}),
            ...(q.imageMatchStatus ? { imageMatchStatus: q.imageMatchStatus } : {}),
            ...(typeof q.imageConfidence === 'number' ? { imageConfidence: q.imageConfidence } : {}),
            ...(q.imageMatchReason ? { imageMatchReason: q.imageMatchReason } : {}),
            options: q.options,
            matchingLeft: q.matchingLeft,
            matchingRight: q.matchingRight,
            answerKey: q.answerKey,
            essayRubric: q.essayRubric,
            explanation: q.explanation.trim().length >= 4 ? q.explanation : 'Sesuai kunci jawaban.',
            published: true,
          },
        });
        if (res.ok) updated += 1;
      }
      setFeedbackBanner(
        `${updated} soal unggahan berhasil dipublikasikan & disesuaikan ke Kelas ${linkedChildGrade} SD agar langsung tampil di Latihan & Evaluasi ${linkedChildName || 'anak'}!`
      );
    } finally {
      setIsSyncingChildGrade(false);
    }
  };

  const openNewForm = () => {
    setEditingId(null);
    const empty = createEmptyForm(filterSubject === 'all' ? subjects[0]?.id ?? 'matematika' : filterSubject, filterGrade || preferredGrade);
    setForm(empty);
    setShortAnswerText('');
    setEssayKeywordsText('');
    setEssaySampleText('');
    setEssayRubricDraft(getEffectiveEssayRubric({ weight: empty.weight }));
    setFormError('');
    setFormImageError('');
    setActiveTab('bank');
    setShowForm(true);
  };

  const openEditForm = (q: AssessmentQuestionRecord) => {
    setEditingId(q.questionId);
    setForm({
      subjectId: q.subjectId,
      grade: q.grade,
      chapterTitle: q.chapterTitle,
      subchapterTitle: q.subchapterTitle,
      type: q.type,
      difficulty: q.difficulty,
      weight: q.weight,
      question: q.question,
      storyContext: q.storyContext,
      imageKey: q.imageKey,
      options: q.options.length > 0 ? [...q.options] : ['', '', '', ''],
      matchingLeft: q.matchingLeft.length > 0 ? [...q.matchingLeft] : ['', ''],
      matchingRight: q.matchingRight.length > 0 ? [...q.matchingRight] : ['', ''],
      answerKey: { ...q.answerKey },
      essayRubric: q.essayRubric,
      explanation: q.explanation,
      published: q.published,
    });
    setShortAnswerText((q.answerKey.acceptedAnswers ?? []).join(', '));
    setEssayKeywordsText((q.answerKey.essayKeywords ?? []).join(', '));
    setEssaySampleText(q.answerKey.sampleEssayAnswer ?? '');
    setEssayRubricDraft(getEffectiveEssayRubric(q));
    setFormError('');
    setFormImageError('');
    setShowForm(true);
  };

  const handleUploadFormImage = async (file: File) => {
    setFormImageError('');
    setIsUploadingFormImage(true);
    setFormImageProgress(10);
    try {
      const uploaded = await questionUploadService.uploadQuestionImage({
        file,
        onProgress: (pct) => setFormImageProgress(pct),
      });
      setForm((prev) => ({ ...prev, imageKey: uploaded.downloadUrl }));
      setFeedbackBanner(`Gambar soal "${file.name}" berhasil disimpan ke cloud!`);
    } catch (err) {
      setFormImageError(
        err instanceof Error ? err.message : 'Gagal mengunggah gambar soal ke cloud.'
      );
    } finally {
      setIsUploadingFormImage(false);
      setFormImageProgress(0);
    }
  };

  const openRubricModal = (res: AssessmentResultRecord) => {
    const essayQuestionsForRes = questions.filter(
      (q) =>
        q.type === 'essay' &&
        (Object.prototype.hasOwnProperty.call(res.answers, q.questionId) ||
          (q.subjectId === res.subjectId && q.grade === res.grade && (res.answers[q.questionId]?.essayText ?? '').trim().length > 0))
    );
    const initialGrades: Record<string, EssayRubricGradeEntry> = {};
    for (const q of essayQuestionsForRes) {
      const existingEntry = res.essayGrades?.[q.questionId];
      const rubric = getEffectiveEssayRubric(q);
      const rubricScores: Record<string, number> = {};
      let awarded = 0;
      let maxPts = 0;
      for (const crit of rubric) {
        const val = existingEntry?.rubricScores?.[crit.id] ?? Math.round(crit.maxPoints * 0.8);
        rubricScores[crit.id] = val;
        awarded += val;
        maxPts += crit.maxPoints;
      }
      initialGrades[q.questionId] = {
        rubricScores,
        awardedPoints: awarded,
        maxPoints: maxPts,
        comment: existingEntry?.comment ?? '',
      };
    }
    setGradingResult(res);
    setRubricGradesDraft(initialGrades);
    setGradingFeedback(res.teacherFeedback ?? '');
    setGradingStatusMsg('');
  };

  const handleTypeChange = (nextType: AssessmentQuestionType) => {
    let nextKey: AssessmentAnswerKey = { correctIndex: 0 };
    if (nextType === 'complex-multiple-choice') nextKey = { correctIndices: [0, 1] };
    else if (nextType === 'true-false') nextKey = { correctBoolean: true };
    else if (nextType === 'short-answer') nextKey = { acceptedAnswers: [] };
    else if (nextType === 'matching') {
      nextKey = {
        matchingMap: {
          [form.matchingLeft[0] || 'Pernyataan 1']: form.matchingRight[0] || 'Pasangan 1',
          [form.matchingLeft[1] || 'Pernyataan 2']: form.matchingRight[1] || 'Pasangan 2',
        },
      };
    } else if (nextType === 'essay') nextKey = { essayKeywords: [], sampleEssayAnswer: '' };

    setForm((prev) => ({
      ...prev,
      type: nextType,
      imageKey: nextType === 'image-based' && !prev.imageKey ? prev.subjectId : prev.imageKey,
      answerKey: nextKey,
    }));
  };

  const handleSubmitQuestion = async (e: FormEvent) => {
    e.preventDefault();
    let finalAnswerKey: AssessmentAnswerKey = { ...form.answerKey };

    if (form.type === 'short-answer') {
      finalAnswerKey = {
        acceptedAnswers: shortAnswerText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      };
    } else if (form.type === 'essay') {
      finalAnswerKey = {
        essayKeywords: essayKeywordsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        sampleEssayAnswer: essaySampleText.trim(),
      };
    } else if (form.type === 'matching') {
      const map: Record<string, string> = {};
      form.matchingLeft.forEach((left, i) => {
        const cleanLeft = left.trim();
        const cleanRight = (form.matchingRight[i] ?? '').trim();
        if (cleanLeft && cleanRight) map[cleanLeft] = cleanRight;
      });
      finalAnswerKey = { matchingMap: map };
    }

    const payload: AssessmentQuestionInput = {
      ...form,
      explanation:
        form.explanation.trim().length >= 4
          ? form.explanation.trim()
          : 'Sesuai kunci jawaban.',
      answerKey: finalAnswerKey,
      ...(form.type === 'essay'
        ? {
            essayRubric: essayRubricDraft
              .filter((item) => item.criterion.trim().length > 0 && Number(item.maxPoints) > 0)
              .slice(0, 6),
          }
        : {}),
    };

    const validation = validateAssessmentQuestionInput(payload);
    if (!validation.valid) {
      setFormError(Object.values(validation.errors)[0] ?? 'Periksa kembali isian formulir soal.');
      return;
    }

    setFormError('');
    setIsSaving(true);
    try {
      const res = await onSaveQuestion({ questionId: editingId ?? undefined, input: payload });
      setFeedbackBanner(res.message);
      if (res.ok) {
        setShowForm(false);
        setEditingId(null);
      } else {
        setFormError(res.message);
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveExamPolicy = async (e: FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setPolicyFeedback('');
    try {
      const res = await onSavePolicy({
        ...policyDraft,
        subjectId: policySubjectId,
        grade: policyGrade,
        policyId: `${policySubjectId}_g${policyGrade}`,
      });
      setPolicyFeedback(res.message);
    } finally {
      setIsSaving(false);
    }
  };

  const handleSeed = async () => {
    setIsSaving(true);
    setFeedbackBanner('');
    try {
      const res = await onSeedQuestions();
      setFeedbackBanner(res.message);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6 animate-pop-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-sm font-semibold text-purple-700">
            Upload &amp; Kelola Soal · {actorName}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
            Bank Soal &amp; Evaluasi Belajar Anak
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <GameButton variant="secondary" size="sm" onClick={handleSeed} disabled={isSaving}>
            <CloudUpload className="h-4 w-4 text-emerald-700" aria-hidden="true" />
            Sinkronkan Cloud
          </GameButton>
          <GameButton variant="primary" size="sm" onClick={openNewForm}>
            <PlusCircle className="h-4 w-4" aria-hidden="true" />
            Tambah Soal Baru
          </GameButton>
        </div>
      </div>

      {/* Ringkasan Statistik */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <GameCard tint="white" padding="md" className="space-y-1">
          <p className="text-xs font-semibold text-slate-500">Total Bank Soal</p>
          <p className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {questions.length}
          </p>
          <p className="text-[11px] text-slate-500">Kelas {allowedGrades[0]}–{allowedGrades[allowedGrades.length - 1]} SD</p>
        </GameCard>

        <GameCard tint="white" padding="md" className="space-y-1">
          <p className="text-xs font-semibold text-slate-500">File Terarsip</p>
          <p className="font-mono text-2xl font-bold text-blue-700 tabular-nums">
            {uploadedFiles.length}
          </p>
          <p className="text-[11px] text-slate-500">Tersimpan di Cloud</p>
        </GameCard>

        <GameCard tint="white" padding="md" className="space-y-1">
          <p className="text-xs font-semibold text-slate-500">Hasil Masuk</p>
          <p className="font-mono text-2xl font-bold text-emerald-700 tabular-nums">
            {totalResultsCount}
          </p>
          <p className="text-[11px] text-slate-500">Latihan &amp; evaluasi anak</p>
        </GameCard>

        <GameCard tint="white" padding="md" className="space-y-1">
          <p className="text-xs font-semibold text-slate-500">Menunggu Rubrik</p>
          <p className={`font-mono text-2xl font-bold tabular-nums ${pendingEssayCount > 0 ? 'text-purple-700' : 'text-slate-900'}`}>
            {pendingEssayCount}
          </p>
          <p className="text-[11px] text-slate-500">Soal uraian perlu dinilai</p>
        </GameCard>
      </div>

      {/* Mode Switch Tabs */}
      <div
        className="grid grid-cols-1 sm:grid-cols-2 lg:inline-flex lg:flex-wrap items-center gap-2 p-2 rounded-2xl bg-slate-100/90 border border-slate-200/90 shadow-inner"
        role="tablist"
        aria-label="Menu Bank Soal dan Aturan Ujian"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'import'}
          onClick={() => setActiveTab('import')}
          className={`cursor-pointer min-h-[44px] px-4 py-2.5 rounded-xl border font-display font-bold text-sm flex items-center justify-center sm:justify-start gap-2.5 transition-all duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-1 ${
            activeTab === 'import'
              ? 'bg-blue-600 border-blue-700 text-white shadow-[0_3px_0_0_rgba(29,78,216,0.45)]'
              : 'bg-white border-slate-200 text-slate-800 shadow-[0_2px_0_0_rgba(148,163,184,0.35)] hover:bg-blue-50/90 hover:border-blue-300 hover:text-blue-800 hover:-translate-y-0.5 active:translate-y-0'
          }`}
        >
          <FileUp
            className={`h-4 w-4 shrink-0 ${activeTab === 'import' ? 'text-white' : 'text-blue-600'}`}
            aria-hidden="true"
          />
          <span>Import dari File</span>
          <span
            className={`px-2 py-0.5 rounded-lg font-mono text-xs font-bold tabular-nums ${
              activeTab === 'import'
                ? 'bg-white/20 text-white'
                : 'bg-blue-50 text-blue-700 border border-blue-200/80'
            }`}
          >
            {uploadedFiles.length}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'bank'}
          onClick={() => setActiveTab('bank')}
          className={`cursor-pointer min-h-[44px] px-4 py-2.5 rounded-xl border font-display font-bold text-sm flex items-center justify-center sm:justify-start gap-2.5 transition-all duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-1 ${
            activeTab === 'bank'
              ? 'bg-blue-600 border-blue-700 text-white shadow-[0_3px_0_0_rgba(29,78,216,0.45)]'
              : 'bg-white border-slate-200 text-slate-800 shadow-[0_2px_0_0_rgba(148,163,184,0.35)] hover:bg-emerald-50/80 hover:border-emerald-300 hover:text-emerald-800 hover:-translate-y-0.5 active:translate-y-0'
          }`}
        >
          <FileText
            className={`h-4 w-4 shrink-0 ${activeTab === 'bank' ? 'text-white' : 'text-emerald-600'}`}
            aria-hidden="true"
          />
          <span>Bank Soal</span>
          <span
            className={`px-2 py-0.5 rounded-lg font-mono text-xs font-bold tabular-nums ${
              activeTab === 'bank'
                ? 'bg-white/20 text-white'
                : 'bg-emerald-50 text-emerald-700 border border-emerald-200/80'
            }`}
          >
            {scopedQuestions.length}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'policy'}
          onClick={() => setActiveTab('policy')}
          className={`cursor-pointer min-h-[44px] px-4 py-2.5 rounded-xl border font-display font-bold text-sm flex items-center justify-center sm:justify-start gap-2.5 transition-all duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-1 ${
            activeTab === 'policy'
              ? 'bg-blue-600 border-blue-700 text-white shadow-[0_3px_0_0_rgba(29,78,216,0.45)]'
              : 'bg-white border-slate-200 text-slate-800 shadow-[0_2px_0_0_rgba(148,163,184,0.35)] hover:bg-amber-50/80 hover:border-amber-300 hover:text-amber-900 hover:-translate-y-0.5 active:translate-y-0'
          }`}
        >
          <ShieldCheck
            className={`h-4 w-4 shrink-0 ${activeTab === 'policy' ? 'text-white' : 'text-amber-600'}`}
            aria-hidden="true"
          />
          <span>Pengatur Waktu &amp; Hasil</span>
          <span
            className={`px-2 py-0.5 rounded-lg font-mono text-xs font-bold tabular-nums ${
              activeTab === 'policy'
                ? 'bg-white/20 text-white'
                : 'bg-amber-50 text-amber-800 border border-amber-200/80'
            }`}
          >
            {totalResultsCount}
          </span>
        </button>
      </div>

      {feedbackBanner && (
        <div
          role="status"
          className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm font-semibold text-emerald-900 flex items-center justify-between gap-3"
        >
          <span className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
            <span className="truncate sm:whitespace-normal">{feedbackBanner}</span>
          </span>
          <button
            type="button"
            onClick={() => setFeedbackBanner('')}
            aria-label="Tutup pemberitahuan"
            className="text-emerald-700 hover:text-emerald-900 p-1 rounded-lg hover:bg-emerald-100 shrink-0"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {role === 'parent' && mismatchedUploadedQuestions.length > 0 && typeof linkedChildGrade === 'number' && (
        <div
          role="alert"
          className="rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 text-xs sm:text-sm text-amber-950">
            <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
            <p>
              Ditemukan <strong>{mismatchedUploadedQuestions.length} soal unggahan Anda</strong> yang masih berstatus draf atau tersimpan di kelas lain, sedangkan{' '}
              <strong>{linkedChildName || 'anak Anda'}</strong> terdaftar di{' '}
              <strong>Kelas {linkedChildGrade} SD</strong>. Sesuaikan agar langsung muncul di menu{' '}
              <strong>Latihan &amp; Evaluasi</strong> anak.
            </p>
          </div>
          <GameButton
            variant="warning"
            size="sm"
            disabled={isSyncingChildGrade}
            onClick={() => void handleSyncUploadedQuestionsToChildGrade()}
            className="shrink-0"
          >
            {isSyncingChildGrade
              ? 'Menyesuaikan...'
              : `Sesuaikan ke Kelas ${linkedChildGrade} SD`}
          </GameButton>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 1: QUESTION BANK CRUD                                         */}
      {/* ================================================================= */}
      {activeTab === 'bank' && (
        <div className="space-y-5">
          {/* Create / Edit Question Form */}
          {showForm && (
            <GameCard tint="white" padding="lg">
              <form onSubmit={handleSubmitQuestion} className="space-y-4">
                <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <h2 className="font-display text-lg font-bold text-slate-900">
                    {editingId ? 'Edit Soal' : 'Buat Soal Baru'}
                  </h2>
                  <button
                    type="button"
                    onClick={() => setShowForm(false)}
                    className="text-xs font-semibold text-slate-600 hover:text-slate-900"
                  >
                    Tutup Form
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label htmlFor="qb-subject" className="block text-xs font-bold text-slate-700 mb-1">
                      Mata Pelajaran
                    </label>
                    <select
                      id="qb-subject"
                      value={form.subjectId}
                      onChange={(e) => setForm((p) => ({ ...p, subjectId: e.target.value }))}
                      className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white text-sm font-semibold"
                    >
                      {subjects.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="qb-grade" className="block text-xs font-bold text-slate-700 mb-1">
                      Kelas SD
                    </label>
                    <select
                      id="qb-grade"
                      value={form.grade}
                      onChange={(e) => setForm((p) => ({ ...p, grade: Number(e.target.value) }))}
                      className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white text-sm font-semibold"
                    >
                      {allowedGrades.map((g) => (
                        <option key={g} value={g}>
                          Kelas {g} SD
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="qb-type" className="block text-xs font-bold text-slate-700 mb-1">
                      Jenis Soal
                    </label>
                    <select
                      id="qb-type"
                      value={form.type}
                      onChange={(e) => handleTypeChange(e.target.value as AssessmentQuestionType)}
                      className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white text-sm font-semibold"
                    >
                      {ALL_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {QUESTION_TYPE_LABELS[t]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label htmlFor="qb-diff" className="block text-xs font-bold text-slate-700 mb-1">
                        Kesulitan
                      </label>
                      <select
                        id="qb-diff"
                        value={form.difficulty}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, difficulty: e.target.value as AssessmentDifficulty }))
                        }
                        className="w-full min-h-[40px] px-2.5 rounded-xl border border-slate-200 bg-white text-sm font-semibold"
                      >
                        <option value="mudah">Mudah</option>
                        <option value="sedang">Sedang</option>
                        <option value="sulit">Sulit</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="qb-weight" className="block text-xs font-bold text-slate-700 mb-1">
                        Bobot Nilai
                      </label>
                      <input
                        id="qb-weight"
                        type="number"
                        min={1}
                        max={100}
                        value={form.weight}
                        onChange={(e) => setForm((p) => ({ ...p, weight: Number(e.target.value) }))}
                        className="w-full min-h-[40px] px-2.5 rounded-xl border border-slate-200 bg-white text-sm font-mono font-bold"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="qb-chapter" className="block text-xs font-bold text-slate-700 mb-1">
                      Bab
                    </label>
                    <input
                      id="qb-chapter"
                      type="text"
                      value={form.chapterTitle}
                      onChange={(e) => setForm((p) => ({ ...p, chapterTitle: e.target.value }))}
                      placeholder="Contoh: Bab 1: Pecahan & Operasi Bilangan"
                      className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="qb-subchapter" className="block text-xs font-bold text-slate-700 mb-1">
                      Subbab
                    </label>
                    <input
                      id="qb-subchapter"
                      type="text"
                      value={form.subchapterTitle}
                      onChange={(e) => setForm((p) => ({ ...p, subchapterTitle: e.target.value }))}
                      placeholder="Contoh: Pecahan Senilai"
                      className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white text-sm"
                    />
                  </div>
                </div>

                {form.type === 'story-problem' && (
                  <div>
                    <label htmlFor="qb-story" className="block text-xs font-bold text-slate-700 mb-1">
                      Teks Cerita Soal
                    </label>
                    <textarea
                      id="qb-story"
                      rows={2}
                      value={form.storyContext}
                      onChange={(e) => setForm((p) => ({ ...p, storyContext: e.target.value }))}
                      placeholder="Tuliskan konteks cerita untuk siswa..."
                      className="w-full p-3 rounded-xl border border-slate-200 bg-white text-sm"
                    />
                  </div>
                )}

                <div>
                  <label htmlFor="qb-question" className="block text-xs font-bold text-slate-700 mb-1">
                    Pertanyaan
                  </label>
                  <textarea
                    id="qb-question"
                    rows={2}
                    value={form.question}
                    onChange={(e) => setForm((p) => ({ ...p, question: e.target.value }))}
                    placeholder="Tuliskan pertanyaan soal yang jelas dan ramah anak..."
                    className="w-full p-3 rounded-xl border border-slate-200 bg-white text-sm"
                  />
                </div>

                <div className="rounded-2xl bg-slate-50/70 p-4 border border-slate-200 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label htmlFor="qb-image" className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                      <ImageIcon className="h-4 w-4 text-blue-600" aria-hidden="true" />
                      Gambar Pendukung Soal (Opsional · JPG / PNG)
                    </label>
                    <div className="flex items-center gap-2">
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 text-white text-xs font-bold cursor-pointer hover:bg-blue-700 transition-colors">
                        <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                        {isUploadingFormImage
                          ? `Mengunggah ${formImageProgress}%...`
                          : form.imageKey
                          ? 'Ganti Gambar'
                          : 'Upload Gambar'}
                        <input
                          type="file"
                          accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                          disabled={isUploadingFormImage}
                          className="sr-only"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void handleUploadFormImage(f);
                            e.currentTarget.value = '';
                          }}
                        />
                      </label>
                      {form.imageKey && (
                        <button
                          type="button"
                          onClick={() => setForm((p) => ({ ...p, imageKey: '' }))}
                          className="text-xs font-bold text-rose-600 hover:underline"
                        >
                          Hapus Gambar
                        </button>
                      )}
                    </div>
                  </div>

                  {isUploadingFormImage && (
                    <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className="h-full bg-blue-600 transition-all duration-200"
                        style={{ width: `${Math.max(8, formImageProgress)}%` }}
                      />
                    </div>
                  )}

                  {formImageError && (
                    <p role="alert" className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
                      {formImageError}
                    </p>
                  )}

                  {isCloudImageReference(form.imageKey) && (
                    <div className="flex items-center gap-3 rounded-xl bg-slate-50 border border-slate-200 p-2.5">
                      <QuestionImagePreview
                        imageKey={form.imageKey}
                        alt="Pratinjau gambar soal"
                        className="w-28 h-20 object-contain rounded-lg bg-white border border-slate-200 shrink-0"
                      />
                      <div className="min-w-0 flex-1 text-xs">
                        <p className="font-bold text-emerald-700">Gambar soal tersimpan di cloud</p>
                        <p className="text-slate-500 truncate">{form.imageKey}</p>
                      </div>
                    </div>
                  )}

                  <input
                    id="qb-image"
                    type="text"
                    value={form.imageKey}
                    onChange={(e) => setForm((p) => ({ ...p, imageKey: e.target.value }))}
                    placeholder="Atau tempel URL gambar https://... / slug mapel (matematika, ipas)"
                    className="w-full min-h-[38px] px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs"
                  />
                </div>

                {/* Type-Specific Options & Answer Key Inputs */}
                {(form.type === 'multiple-choice' ||
                  form.type === 'image-based' ||
                  form.type === 'story-problem' ||
                  form.type === 'complex-multiple-choice') && (
                  <div className="space-y-2 rounded-2xl bg-white p-4 border border-slate-200">
                    <p className="text-xs font-bold text-slate-700">
                      Pilihan Jawaban & Kunci Jawaban ({form.type === 'complex-multiple-choice' ? 'Centang semua yang benar' : 'Pilih 1 jawaban benar'})
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {form.options.map((opt, idx) => {
                        const isSelected =
                          form.type === 'complex-multiple-choice'
                            ? (form.answerKey.correctIndices ?? []).includes(idx)
                            : form.answerKey.correctIndex === idx;
                        return (
                          <div key={idx} className="flex items-center gap-2">
                            <input
                              type={form.type === 'complex-multiple-choice' ? 'checkbox' : 'radio'}
                              name="qb-correct-key"
                              checked={isSelected}
                              onChange={() => {
                                if (form.type === 'complex-multiple-choice') {
                                  const prev = form.answerKey.correctIndices ?? [];
                                  const next = prev.includes(idx)
                                    ? prev.filter((x) => x !== idx)
                                    : [...prev, idx].sort((a, b) => a - b);
                                  setForm((p) => ({ ...p, answerKey: { correctIndices: next } }));
                                } else {
                                  setForm((p) => ({ ...p, answerKey: { correctIndex: idx } }));
                                }
                              }}
                              aria-label={`Tandai pilihan ${idx + 1} sebagai kunci jawaban`}
                            />
                            <input
                              type="text"
                              value={opt}
                              onChange={(e) => {
                                const nextOpts = [...form.options];
                                nextOpts[idx] = e.target.value;
                                setForm((p) => ({ ...p, options: nextOpts }));
                              }}
                              placeholder={`Pilihan ${String.fromCharCode(65 + idx)}`}
                              className="flex-1 min-h-[38px] px-3 rounded-xl border border-slate-200 text-sm"
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {form.type === 'true-false' && (
                  <div className="rounded-2xl bg-white p-4 border border-slate-200 flex items-center gap-4">
                    <span className="text-xs font-bold text-slate-700">Kunci Jawaban:</span>
                    <label className="inline-flex items-center gap-2 text-sm font-semibold">
                      <input
                        type="radio"
                        name="qb-tf"
                        checked={form.answerKey.correctBoolean === true}
                        onChange={() => setForm((p) => ({ ...p, answerKey: { correctBoolean: true } }))}
                      />
                      Benar
                    </label>
                    <label className="inline-flex items-center gap-2 text-sm font-semibold">
                      <input
                        type="radio"
                        name="qb-tf"
                        checked={form.answerKey.correctBoolean === false}
                        onChange={() => setForm((p) => ({ ...p, answerKey: { correctBoolean: false } }))}
                      />
                      Salah
                    </label>
                  </div>
                )}

                {form.type === 'short-answer' && (
                  <div className="rounded-2xl bg-white p-4 border border-slate-200 space-y-1.5">
                    <label htmlFor="qb-short-key" className="block text-xs font-bold text-slate-700">
                      Kunci Jawaban Isian Singkat (pisahkan variasi benar dengan koma)
                    </label>
                    <input
                      id="qb-short-key"
                      type="text"
                      value={shortAnswerText}
                      onChange={(e) => setShortAnswerText(e.target.value)}
                      placeholder="Contoh: 60, enam puluh"
                      className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 text-sm"
                    />
                  </div>
                )}

                {form.type === 'matching' && (
                  <div className="rounded-2xl bg-white p-4 border border-slate-200 space-y-2">
                    <p className="text-xs font-bold text-slate-700">
                      Pasangan Menjodohkan (Kiri → Kanan yang Benar)
                    </p>
                    {form.matchingLeft.map((leftVal, idx) => (
                      <div key={idx} className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={leftVal}
                          onChange={(e) => {
                            const next = [...form.matchingLeft];
                            next[idx] = e.target.value;
                            setForm((p) => ({ ...p, matchingLeft: next }));
                          }}
                          placeholder={`Item kiri ${idx + 1}`}
                          className="min-h-[38px] px-3 rounded-xl border border-slate-200 text-sm"
                        />
                        <input
                          type="text"
                          value={form.matchingRight[idx] ?? ''}
                          onChange={(e) => {
                            const next = [...form.matchingRight];
                            next[idx] = e.target.value;
                            setForm((p) => ({ ...p, matchingRight: next }));
                          }}
                          placeholder={`Pasangan benar ${idx + 1}`}
                          className="min-h-[38px] px-3 rounded-xl border border-slate-200 text-sm"
                        />
                      </div>
                    ))}
                  </div>
                )}

                {form.type === 'essay' && (
                  <div className="rounded-2xl bg-white p-4 border border-slate-200 space-y-3">
                    <div>
                      <label htmlFor="qb-essay-kw" className="block text-xs font-bold text-slate-700 mb-1">
                        Kata Kunci Acuan Awal Uraian (pisahkan dengan koma)
                      </label>
                      <input
                        id="qb-essay-kw"
                        type="text"
                        value={essayKeywordsText}
                        onChange={(e) => setEssayKeywordsText(e.target.value)}
                        placeholder="Contoh: fotosintesis, matahari, daun"
                        className="w-full min-h-[38px] px-3 rounded-xl border border-slate-200 text-sm"
                      />
                      <p className="text-[11px] text-slate-500 mt-1">
                        Jawaban uraian berbeda kata tidak akan otomatis disalahkan — guru menilai memakai rubrik di bawah.
                      </p>
                    </div>
                    <div>
                      <label htmlFor="qb-essay-sample" className="block text-xs font-bold text-slate-700 mb-1">
                        Contoh Jawaban Sempurna (Ditampilkan di Pembahasan)
                      </label>
                      <input
                        id="qb-essay-sample"
                        type="text"
                        value={essaySampleText}
                        onChange={(e) => setEssaySampleText(e.target.value)}
                        placeholder="Contoh jawaban ideal..."
                        className="w-full min-h-[38px] px-3 rounded-xl border border-slate-200 text-sm"
                      />
                    </div>

                    <div className="pt-2 border-t border-slate-100 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-bold text-purple-800">
                          Rubrik Penilaian Uraian (Total Maks:{' '}
                          {essayRubricDraft.reduce((s, r) => s + (Number(r.maxPoints) || 0), 0)} poin)
                        </p>
                        {essayRubricDraft.length < 6 && (
                          <button
                            type="button"
                            onClick={() =>
                              setEssayRubricDraft((prev) => [
                                ...prev,
                                {
                                  id: `rub_${Date.now().toString(36)}`,
                                  criterion: 'Kriteria Baru',
                                  maxPoints: 5,
                                  description: '',
                                },
                              ])
                            }
                            className="text-xs font-bold text-blue-700 hover:underline"
                          >
                            + Tambah Kriteria
                          </button>
                        )}
                      </div>
                      {essayRubricDraft.map((crit, idx) => (
                        <div
                          key={crit.id || idx}
                          className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-purple-50/40 rounded-xl p-2 border border-purple-100"
                        >
                          <input
                            type="text"
                            value={crit.criterion}
                            onChange={(e) =>
                              setEssayRubricDraft((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, criterion: e.target.value } : r))
                              )
                            }
                            placeholder="Nama kriteria"
                            className="sm:col-span-5 min-h-[34px] px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold"
                          />
                          <input
                            type="text"
                            value={crit.description}
                            onChange={(e) =>
                              setEssayRubricDraft((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, description: e.target.value } : r))
                              )
                            }
                            placeholder="Panduan penilaian"
                            className="sm:col-span-4 min-h-[34px] px-2.5 rounded-lg border border-slate-200 bg-white text-xs"
                          />
                          <input
                            type="number"
                            min={1}
                            max={100}
                            value={crit.maxPoints}
                            onChange={(e) =>
                              setEssayRubricDraft((prev) =>
                                prev.map((r, i) =>
                                  i === idx ? { ...r, maxPoints: Math.max(1, Number(e.target.value) || 1) } : r
                                )
                              )
                            }
                            aria-label={`Poin maksimal kriteria ${idx + 1}`}
                            className="sm:col-span-2 min-h-[34px] px-2 rounded-lg border border-slate-200 bg-white font-mono text-xs font-bold text-center"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setEssayRubricDraft((prev) => prev.filter((_, i) => i !== idx))
                            }
                            aria-label="Hapus kriteria rubrik"
                            className="sm:col-span-1 text-xs font-bold text-rose-600 hover:underline justify-self-center"
                          >
                            Hapus
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <label className="inline-flex items-center gap-2 text-sm font-bold text-slate-800">
                    <input
                      type="checkbox"
                      checked={form.published}
                      onChange={(e) => setForm((p) => ({ ...p, published: e.target.checked }))}
                    />
                    Publikasikan soal ini agar tampil di siswa Kelas {form.grade}
                  </label>

                  <div className="flex items-center gap-2">
                    <GameButton variant="secondary" size="sm" onClick={() => setShowForm(false)}>
                      Batal
                    </GameButton>
                    <GameButton variant="primary" size="sm" type="submit" disabled={isSaving}>
                      {isSaving ? 'Menyimpan...' : editingId ? 'Simpan Perubahan' : 'Simpan Soal'}
                    </GameButton>
                  </div>
                </div>

                {formError && (
                  <p role="alert" className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
                    {formError}
                  </p>
                )}
              </form>
            </GameCard>
          )}

          {/* Filter Strip + Unified Question List */}
          <GameCard tint="white" padding="lg" className="space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 mr-1">
                  <Filter className="h-4 w-4" aria-hidden="true" />
                  Filter
                </span>
                <select
                  aria-label="Filter mata pelajaran"
                  value={filterSubject}
                  onChange={(e) => setFilterSubject(e.target.value)}
                  className="min-h-[38px] px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800"
                >
                  <option value="all">Semua Pelajaran</option>
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter kelas"
                  value={filterGrade}
                  onChange={(e) => setFilterGrade(Number(e.target.value))}
                  className="min-h-[38px] px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800"
                >
                  <option value={0}>Semua Kelas</option>
                  {allowedGrades.map((g) => (
                    <option key={g} value={g}>
                      Kelas {g} SD
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter jenis soal"
                  value={filterType}
                  onChange={(e) => setFilterType(e.target.value)}
                  className="min-h-[38px] px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800"
                >
                  <option value="all">Semua Tipe Soal</option>
                  {ALL_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {QUESTION_TYPE_LABELS[t]}
                    </option>
                  ))}
                </select>

                {hasActiveFilter && (
                  <button
                    type="button"
                    onClick={() => {
                      setFilterSubject('all');
                      setFilterGrade(0);
                      setFilterType('all');
                    }}
                    className="inline-flex items-center gap-1 min-h-[38px] px-3 rounded-xl text-xs font-semibold text-blue-700 hover:bg-blue-50 transition-colors"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    Reset
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <p className="text-xs font-medium text-slate-500 tabular-nums">
                  Menampilkan <strong className="text-slate-800">{scopedQuestions.length}</strong> soal
                </p>
                {role === 'parent' && onDeleteAllQuestions && questions.length > 0 && (
                  <GameButton
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setDeleteAllConfirmed(false);
                      setShowDeleteAllModal(true);
                    }}
                    className="text-rose-700 hover:bg-rose-50 hover:text-rose-800"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Hapus Semua
                  </GameButton>
                )}
              </div>
            </div>

            {scopedQuestions.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-10 text-center space-y-2">
                <p className="font-display font-bold text-slate-800">
                  {questions.length === 0
                    ? 'Bank soal saat ini kosong.'
                    : 'Belum ada soal yang cocok dengan filter ini.'}
                </p>
                <p className="text-xs text-slate-500">
                  {questions.length === 0
                    ? 'Klik "Tambah Soal Baru" atau buka tab "Import dari File" untuk menambahkan soal.'
                    : 'Ubah filter di atas atau klik "Tambah Soal Baru" untuk membuat soal baru.'}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {scopedQuestions.map((q) => (
                  <div
                    key={q.questionId}
                    className="py-4 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
                  >
                    <div className="space-y-1.5 flex-1 min-w-0">
                      <p className="text-xs text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="font-semibold text-blue-700">
                          {QUESTION_TYPE_LABELS[q.type]}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          Kelas {q.grade} {subjects.find((s) => s.id === q.subjectId)?.name ?? q.subjectId}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{DIFFICULTY_LABELS[q.difficulty]}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">Bobot {q.weight}</span>
                        <span aria-hidden="true">·</span>
                        <span className={q.published ? 'font-semibold text-emerald-700' : 'font-semibold text-slate-500'}>
                          {q.published ? 'Terbit' : 'Draf'}
                        </span>
                      </p>

                      <p className="font-display font-bold text-base text-slate-900 leading-snug">
                        {q.question}
                      </p>

                      {isCloudImageReference(q.imageKey) && (
                        <div className="pt-1 flex items-center gap-2.5">
                          <QuestionImagePreview
                            imageKey={q.imageKey}
                            alt={`Gambar soal ${q.subchapterTitle}`}
                            className="w-24 h-16 object-contain rounded-lg border border-slate-200 bg-slate-50"
                          />
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600">
                            <ImageIcon className="h-3.5 w-3.5 text-purple-600" aria-hidden="true" />
                            Gambar pendukung terpasang
                          </span>
                        </div>
                      )}

                      <p className="text-xs text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span>{q.chapterTitle}</span>
                        <span aria-hidden="true">·</span>
                        <span>{q.subchapterTitle}</span>
                      </p>

                      <p className="text-xs text-emerald-700 font-semibold">
                        Kunci: {formatAnswerKeyDisplay(q)}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 sm:pt-1">
                      <GameButton variant="secondary" size="sm" onClick={() => openEditForm(q)}>
                        <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                        Edit
                      </GameButton>
                      {confirmDeleteId === q.questionId ? (
                        <div className="flex items-center gap-1.5">
                          <GameButton
                            variant="danger"
                            size="sm"
                            onClick={async () => {
                              const res = await onDeleteQuestion(q.questionId);
                              setFeedbackBanner(res.message);
                              setConfirmDeleteId(null);
                            }}
                          >
                            Hapus
                          </GameButton>
                          <GameButton
                            variant="secondary"
                            size="sm"
                            onClick={() => setConfirmDeleteId(null)}
                          >
                            Batal
                          </GameButton>
                        </div>
                      ) : (
                        <GameButton
                          variant="ghost"
                          size="sm"
                          aria-label={`Hapus soal ${q.question.slice(0, 24)}`}
                          onClick={() => setConfirmDeleteId(q.questionId)}
                        >
                          <Trash2 className="h-4 w-4 text-rose-600" aria-hidden="true" />
                        </GameButton>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </GameCard>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: IMPORT SOAL DARI FILE (PDF/DOCX/XLSX/PPTX/JPG/PNG)         */}
      {/* ================================================================= */}
      {activeTab === 'import' && (
        <QuestionFileImportPanel
          allowedGrades={allowedGrades}
          defaultGrade={preferredGrade}
          linkedChildGrade={linkedChildGrade}
          linkedChildName={linkedChildName}
          subjects={subjects}
          existingQuestions={questions}
          uploadedFiles={uploadedFiles}
          actorUid={actorUid}
          actorName={actorName}
          onSaveQuestion={onSaveQuestion}
          onSaveUploadedFile={onSaveUploadedFile}
          onDeleteUploadedFile={onDeleteUploadedFile}
          onImportCompleted={(count) => {
            setFeedbackBanner(
              `${count} soal dari file berhasil divalidasi dan disimpan permanen ke Bank Soal Cloud!`
            );
          }}
        />
      )}

      {/* ================================================================= */}
      {/* TAB 3: EXAM POLICY CONFIG & STUDENT SUBMISSIONS                   */}
      {/* ================================================================= */}
      {activeTab === 'policy' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
          {/* Exam Policy Form */}
          <GameCard tint="white" padding="lg" className="h-full flex flex-col">
            <form onSubmit={handleSaveExamPolicy} className="space-y-4 flex-1 flex flex-col">
              <div className="space-y-1">
                <h2 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
                  <Clock className="h-5 w-5 text-blue-600" aria-hidden="true" />
                  Pengatur Waktu Mode Evaluasi & Mode Ujian
                </h2>
                <p className="text-xs text-slate-600">
                  Orang Tua dapat mengatur durasi hitung mundur secara terpisah untuk Mode Evaluasi dan Mode Ujian, serta izin resume &amp; kebijakan tampilan hasil anak.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="pol-subject" className="block text-xs font-bold text-slate-700 mb-1">
                    Mata Pelajaran
                  </label>
                  <select
                    id="pol-subject"
                    value={policySubjectId}
                    onChange={(e) => handlePolicyTargetChange(e.target.value, policyGrade)}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold"
                  >
                    {subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="pol-grade" className="block text-xs font-bold text-slate-700 mb-1">
                    Kelas
                  </label>
                  <select
                    id="pol-grade"
                    value={policyGrade}
                    onChange={(e) => handlePolicyTargetChange(policySubjectId, Number(e.target.value))}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold"
                  >
                    {allowedGrades.map((g) => (
                      <option key={g} value={g}>
                        Kelas {g} SD
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Pengatur Waktu Mode Evaluasi */}
              <div className="space-y-3 rounded-2xl bg-purple-50/70 border border-purple-200 p-4">
                <div className="flex items-center justify-between gap-3">
                  <label htmlFor="pol-eval-enabled" className="text-sm font-display font-bold text-purple-950">
                    Timer Mode Evaluasi
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-purple-800 cursor-pointer">
                    <input
                      id="pol-eval-enabled"
                      type="checkbox"
                      checked={policyDraft.evalTimerEnabled}
                      onChange={(e) =>
                        setPolicyDraft((p) => ({ ...p, evalTimerEnabled: e.target.checked }))
                      }
                    />
                    {policyDraft.evalTimerEnabled ? 'Aktif' : 'Nonaktif'}
                  </label>
                </div>

                {policyDraft.evalTimerEnabled ? (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-3">
                      <label htmlFor="pol-eval-mins" className="text-xs font-bold text-purple-900">
                        Durasi Mode Evaluasi (menit, 1–120):
                      </label>
                      <input
                        id="pol-eval-mins"
                        type="number"
                        min={1}
                        max={120}
                        value={policyDraft.evalTimerMinutes}
                        onChange={(e) =>
                          setPolicyDraft((p) => ({
                            ...p,
                            evalTimerMinutes: Number(e.target.value),
                          }))
                        }
                        className="w-24 min-h-[38px] px-3 rounded-xl border border-purple-200 bg-white font-mono text-sm font-bold text-slate-900"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {[10, 15, 20, 30].map((mins) => (
                        <button
                          key={mins}
                          type="button"
                          onClick={() => setPolicyDraft((p) => ({ ...p, evalTimerMinutes: mins }))}
                          className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition-all ${
                            policyDraft.evalTimerMinutes === mins
                              ? 'bg-purple-600 text-white border-purple-700'
                              : 'bg-white text-purple-800 border-purple-200 hover:bg-purple-100'
                          }`}
                        >
                          {mins} mnt
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="text-xs font-medium text-purple-800">
                    Mode Evaluasi berjalan tanpa batas waktu hitung mundur.
                  </p>
                )}
              </div>

              {/* Pengatur Waktu Mode Ujian */}
              <div className="space-y-3 rounded-2xl bg-amber-50/70 border border-amber-200 p-4">
                <div className="flex items-center justify-between gap-3">
                  <label htmlFor="pol-exam-enabled" className="text-sm font-display font-bold text-amber-950">
                    Timer Mode Ujian
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-amber-900 cursor-pointer">
                    <input
                      id="pol-exam-enabled"
                      type="checkbox"
                      checked={policyDraft.timerEnabled}
                      onChange={(e) =>
                        setPolicyDraft((p) => ({ ...p, timerEnabled: e.target.checked }))
                      }
                    />
                    {policyDraft.timerEnabled ? 'Aktif' : 'Nonaktif'}
                  </label>
                </div>

                {policyDraft.timerEnabled ? (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-3">
                      <label htmlFor="pol-mins" className="text-xs font-bold text-amber-900">
                        Durasi Mode Ujian (menit, 1–120):
                      </label>
                      <input
                        id="pol-mins"
                        type="number"
                        min={1}
                        max={120}
                        value={policyDraft.timerMinutes}
                        onChange={(e) =>
                          setPolicyDraft((p) => ({ ...p, timerMinutes: Number(e.target.value) }))
                        }
                        className="w-24 min-h-[38px] px-3 rounded-xl border border-amber-200 bg-white font-mono text-sm font-bold text-slate-900"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {[15, 30, 45, 60].map((mins) => (
                        <button
                          key={mins}
                          type="button"
                          onClick={() => setPolicyDraft((p) => ({ ...p, timerMinutes: mins }))}
                          className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition-all ${
                            policyDraft.timerMinutes === mins
                              ? 'bg-amber-600 text-white border-amber-700'
                              : 'bg-white text-amber-900 border-amber-200 hover:bg-amber-100'
                          }`}
                        >
                          {mins} mnt
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="text-xs font-medium text-amber-900">
                    Mode Ujian berjalan tanpa batas waktu hitung mundur.
                  </p>
                )}
              </div>

              <div className="space-y-3 rounded-2xl bg-slate-50 border border-slate-200 p-4">
                <label className="flex items-center justify-between gap-3 text-sm font-bold text-slate-800">
                  <span>Izinkan Resume Jika Koneksi Terputus</span>
                  <input
                    type="checkbox"
                    checked={policyDraft.allowResumeOnDisconnect}
                    onChange={(e) =>
                      setPolicyDraft((p) => ({ ...p, allowResumeOnDisconnect: e.target.checked }))
                    }
                  />
                </label>

                <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-200">
                  <label htmlFor="pol-kkm" className="text-xs font-bold text-slate-600">
                    Nilai Ketuntasan Minimal (KKM):
                  </label>
                  <input
                    id="pol-kkm"
                    type="number"
                    min={0}
                    max={100}
                    value={policyDraft.passingScore}
                    onChange={(e) =>
                      setPolicyDraft((p) => ({ ...p, passingScore: Number(e.target.value) }))
                    }
                    className="w-24 min-h-[38px] px-3 rounded-xl border border-slate-200 bg-white font-mono text-sm font-bold"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-bold text-slate-700">
                  Aturan Tampilan Hasil Evaluasi & Ujian Setelah Selesai:
                </p>
                {(['score-and-review', 'score-only', 'teacher-release'] as ExamResultPolicy[]).map(
                  (polKey) => {
                    const info = EXAM_RESULT_POLICY_LABELS[polKey];
                    const selected = policyDraft.resultPolicy === polKey;
                    return (
                      <label
                        key={polKey}
                        className={`block rounded-2xl border p-3 cursor-pointer transition-colors ${
                          selected
                            ? 'bg-blue-50/80 border-blue-400'
                            : 'bg-white border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <input
                            type="radio"
                            name="exam-result-policy"
                            checked={selected}
                            onChange={() => setPolicyDraft((p) => ({ ...p, resultPolicy: polKey }))}
                            className="mt-1"
                          />
                          <div>
                            <p className="font-display font-bold text-sm text-slate-900">
                              {info.label}
                            </p>
                            <p className="text-xs text-slate-600 mt-0.5">{info.desc}</p>
                          </div>
                        </div>
                      </label>
                    );
                  }
                )}
              </div>

              {policyFeedback && (
                <p
                  role="status"
                  className="text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2"
                >
                  {policyFeedback}
                </p>
              )}

              <div className="pt-2 mt-auto">
                <GameButton variant="primary" size="md" type="submit" fullWidth disabled={isSaving}>
                  {isSaving ? 'Menyimpan...' : 'Simpan Pengaturan Waktu & Aturan'}
                </GameButton>
              </div>
            </form>
          </GameCard>

          {/* Student Assessment Results (assessment_results) + Essay Rubric Review */}
          <GameCard tint="white" padding="lg" className="h-full flex flex-col space-y-4">
            <div className="space-y-1">
              <h2 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
                <ClipboardCheck className="h-5 w-5 text-emerald-600" aria-hidden="true" />
                Hasil Penilaian Otomatis Anak
              </h2>
              <p className="text-xs text-slate-600">
                Nilai objektif terkunci otomatis. Untuk soal uraian, klik &ldquo;Nilai Uraian&rdquo; untuk memberi skor berbasis rubrik Orang Tua.
              </p>
            </div>

            {assessmentResults.length === 0 && submissions.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center space-y-1.5">
                <p className="font-display font-bold text-sm text-slate-700">
                  Belum ada pengumpulan latihan atau evaluasi dari anak.
                </p>
                <p className="text-xs text-slate-500">
                  Hasil pengerjaan anak yang terhubung akan muncul otomatis di sini.
                </p>
              </div>
            ) : assessmentResults.length > 0 ? (
              <div className="divide-y divide-slate-100 max-h-[600px] overflow-y-auto pr-1">
                {assessmentResults.map((res) => (
                  <div
                    key={res.resultId}
                    className="py-3.5 first:pt-1 last:pb-1 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-0.5 min-w-0">
                        <p className="font-display font-bold text-sm text-slate-900">
                          {res.studentName}{' '}
                          <span className="text-xs font-medium text-slate-500">
                            · Kelas {res.classCode}
                          </span>
                        </p>
                        <p className="text-xs text-slate-600">
                          {res.subjectName} · {ASSESSMENT_MODE_META[res.mode].title} ·{' '}
                          {formatDurationLabel(res.durationSeconds)}
                        </p>
                        <p className="text-[11px] text-slate-500 tabular-nums">
                          Benar {res.correctCount} · Salah {res.incorrectCount} · Kosong {res.unansweredCount} · Ketepatan{' '}
                          {res.accuracyPercent}%
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-mono text-xl font-bold text-blue-700 tabular-nums">
                          {res.finalScore}
                        </p>
                        <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                          {res.earnedWeight}/{res.totalWeight} poin
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <span
                        className={`text-xs font-semibold ${
                          res.reviewStatus === 'pending_review'
                            ? 'text-purple-700'
                            : res.reviewStatus === 'graded'
                              ? 'text-emerald-700'
                              : 'text-blue-700'
                        }`}
                      >
                        {res.reviewStatus === 'pending_review'
                          ? `${res.pendingEssayCount} Uraian Menunggu Rubrik`
                          : res.reviewStatus === 'graded'
                            ? `Rubrik Dinilai (${res.reviewedBy || 'Orang Tua'})`
                            : 'Dinilai Otomatis'}
                      </span>

                      {(res.pendingEssayCount > 0 || res.essayGrades) && onGradeEssayResult && (
                        <GameButton
                          variant={res.pendingEssayCount > 0 ? 'purple' : 'secondary'}
                          size="sm"
                          onClick={() => openRubricModal(res)}
                        >
                          {res.pendingEssayCount > 0 ? 'Nilai Uraian (Rubrik)' : 'Tinjau Rubrik'}
                        </GameButton>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="divide-y divide-slate-100 max-h-[600px] overflow-y-auto pr-1">
                {submissions.map((sub) => (
                  <div
                    key={sub.submissionId}
                    className="py-3.5 first:pt-1 last:pb-1 flex items-center justify-between gap-3"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <p className="font-display font-bold text-sm text-slate-900">
                        {sub.studentName}{' '}
                        <span className="text-xs font-medium text-slate-500">
                          · Kelas {sub.classCode}
                        </span>
                      </p>
                      <p className="text-xs text-slate-600 tabular-nums">
                        {sub.subjectName} · {ASSESSMENT_MODE_META[sub.mode].title} · Terjawab{' '}
                        {sub.answeredCount}/{sub.totalQuestions}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-mono text-xl font-bold text-blue-700 tabular-nums">
                        {sub.score}
                      </p>
                      <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                        {sub.earnedWeight}/{sub.totalWeight} poin
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </GameCard>
        </div>
      )}

      {/* Teacher Essay Rubric Grading Modal */}
      {gradingResult && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="rubric-modal-title"
        >
          <div className="w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-3xl bg-white border-2 border-slate-200 shadow-2xl p-6 space-y-5 animate-pop-in">
            <div className="space-y-1">
              <h2 id="rubric-modal-title" className="font-display text-xl font-bold text-slate-900">
                Penilaian Rubrik Uraian — {gradingResult.studentName}
              </h2>
              <p className="text-xs text-slate-600">
                {gradingResult.subjectName} · Kelas {gradingResult.classCode} · Skor Objektif terkunci:{' '}
                <strong>
                  {gradingResult.objectiveEarnedWeight}/{gradingResult.objectiveTotalWeight} poin
                </strong>
              </p>
            </div>

            {Object.keys(rubricGradesDraft).length === 0 ? (
              <p className="text-sm text-slate-600 bg-slate-50 border border-slate-200 rounded-2xl p-4">
                Tidak ada soal uraian yang ditemukan pada sesi ini.
              </p>
            ) : (
              <div className="space-y-4">
                {Object.keys(rubricGradesDraft).map((qId) => {
                  const q = questions.find((item) => item.questionId === qId);
                  if (!q) return null;
                  const rubric = getEffectiveEssayRubric(q);
                  const entry = rubricGradesDraft[qId];
                  const studentText = gradingResult.answers[qId]?.essayText ?? '(Kosong)';
                  const subtotal = rubric.reduce(
                    (sum, crit) => sum + Math.max(0, Math.min(crit.maxPoints, Number(entry.rubricScores?.[crit.id] ?? 0))),
                    0
                  );
                  const maxPts = rubric.reduce((sum, crit) => sum + crit.maxPoints, 0);

                  return (
                    <div key={qId} className="rounded-2xl border border-purple-200 bg-purple-50/40 p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-display font-bold text-sm text-slate-900">{q.question}</p>
                        <span className="font-mono text-sm font-bold text-purple-800 shrink-0">
                          {subtotal}/{maxPts} poin
                        </span>
                      </div>

                      <div className="rounded-xl bg-white border border-slate-200 p-3 text-xs space-y-1">
                        <p className="font-bold text-slate-500">Jawaban Siswa:</p>
                        <p className="text-slate-900 leading-relaxed">{studentText}</p>
                      </div>

                      <div className="space-y-2">
                        {rubric.map((crit) => {
                          const currentVal = entry.rubricScores?.[crit.id] ?? 0;
                          return (
                            <div
                              key={crit.id}
                              className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl bg-white border border-purple-100 p-2.5"
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-slate-800">
                                  {crit.criterion}{' '}
                                  <span className="font-normal text-slate-500">(maks {crit.maxPoints})</span>
                                </p>
                                {crit.description && (
                                  <p className="text-[11px] text-slate-500">{crit.description}</p>
                                )}
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <input
                                  type="range"
                                  min={0}
                                  max={crit.maxPoints}
                                  value={currentVal}
                                  onChange={(e) => {
                                    const nextVal = Number(e.target.value);
                                    setRubricGradesDraft((prev) => ({
                                      ...prev,
                                      [qId]: {
                                        ...prev[qId],
                                        rubricScores: {
                                          ...prev[qId].rubricScores,
                                          [crit.id]: nextVal,
                                        },
                                      },
                                    }));
                                  }}
                                  aria-label={`Skor ${crit.criterion}`}
                                  className="w-24 accent-purple-600"
                                />
                                <span className="font-mono text-xs font-bold text-purple-800 w-10 text-right tabular-nums">
                                  {currentVal}/{crit.maxPoints}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      <input
                        type="text"
                        value={entry.comment}
                        onChange={(e) =>
                          setRubricGradesDraft((prev) => ({
                            ...prev,
                            [qId]: { ...prev[qId], comment: e.target.value },
                          }))
                        }
                        placeholder="Catatan Orang Tua untuk jawaban uraian ini (opsional)..."
                        className="w-full min-h-[36px] px-3 rounded-xl border border-slate-200 bg-white text-xs"
                      />
                    </div>
                  );
                })}
              </div>
            )}

            <div>
              <label htmlFor="rubric-general-feedback" className="block text-xs font-bold text-slate-700 mb-1">
                Umpan Balik Orang Tua untuk Anak
              </label>
              <textarea
                id="rubric-general-feedback"
                rows={2}
                value={gradingFeedback}
                onChange={(e) => setGradingFeedback(e.target.value)}
                placeholder="Apresiasi dan saran belajar untuk anak..."
                className="w-full p-3 rounded-xl border border-slate-200 text-xs"
              />
            </div>

            {gradingStatusMsg && (
              <p role="status" className="text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
                {gradingStatusMsg}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
              <GameButton
                variant="secondary"
                size="md"
                onClick={() => setGradingResult(null)}
                disabled={isSavingGrade}
              >
                Tutup
              </GameButton>
              {Object.keys(rubricGradesDraft).length > 0 && onGradeEssayResult && (
                <GameButton
                  variant="purple"
                  size="md"
                  disabled={isSavingGrade}
                  onClick={async () => {
                    setIsSavingGrade(true);
                    const updated = applyTeacherRubricGrades({
                      result: gradingResult,
                      questions,
                      essayGrades: rubricGradesDraft,
                      reviewerName: actorName,
                      teacherFeedback: gradingFeedback,
                    });
                    const res = await onGradeEssayResult(updated);
                    setGradingStatusMsg(res.message);
                    setIsSavingGrade(false);
                    if (res.ok) {
                      setTimeout(() => setGradingResult(null), 500);
                    }
                  }}
                >
                  {isSavingGrade ? 'Menyimpan...' : 'Simpan Nilai Rubrik'}
                </GameButton>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Delete All Questions Confirmation Modal */}
      {showDeleteAllModal && onDeleteAllQuestions && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-all-modal-title"
        >
          <div className="w-full max-w-md rounded-3xl bg-white border border-rose-200 shadow-2xl p-6 space-y-5 animate-pop-in">
            <div className="flex items-start gap-3">
              <div className="h-11 w-11 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <h2 id="delete-all-modal-title" className="font-display text-lg font-bold text-slate-900">
                  Hapus Semua Bank Soal?
                </h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Tindakan ini akan menghapus seluruh soal milik Anda dari Cloud Firestore dan membersihkan soal bawaan dari tampilan Bank Soal.
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-rose-50/70 border border-rose-200/80 p-3.5 text-xs text-rose-900 space-y-1">
              <p className="font-semibold tabular-nums">
                Total soal di Bank Soal saat ini: <strong>{questions.length} soal</strong>
              </p>
              <p className="text-rose-800">
                Soal milik Anda yang terhapus dari Cloud tidak dapat dikembalikan. Soal milik akun lain (jika ada) akan tetap aman dan dilewati.
              </p>
            </div>

            <label className="flex items-start gap-2.5 text-xs font-semibold text-slate-800 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={deleteAllConfirmed}
                disabled={isDeletingAll}
                onChange={(e) => setDeleteAllConfirmed(e.target.checked)}
                className="mt-0.5 accent-rose-600"
              />
              <span>Saya yakin ingin menghapus semua soal di Bank Soal ini</span>
            </label>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
              <GameButton
                variant="secondary"
                size="md"
                disabled={isDeletingAll}
                onClick={() => {
                  setShowDeleteAllModal(false);
                  setDeleteAllConfirmed(false);
                }}
              >
                Batal
              </GameButton>
              <GameButton
                variant="danger"
                size="md"
                disabled={!deleteAllConfirmed || isDeletingAll}
                onClick={async () => {
                  if (!deleteAllConfirmed || isDeletingAll) return;
                  setIsDeletingAll(true);
                  try {
                    const res = await onDeleteAllQuestions();
                    setFeedbackBanner(res.message);
                    setConfirmDeleteId(null);
                    setShowForm(false);
                    setShowDeleteAllModal(false);
                    setDeleteAllConfirmed(false);
                  } finally {
                    setIsDeletingAll(false);
                  }
                }}
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                {isDeletingAll ? 'Menghapus...' : 'Ya, Hapus Semua'}
              </GameButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
