import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  CloudCheck,
  FileCheck2,
  HelpCircle,
  Lock,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Star,
  Trophy,
  XCircle,
} from 'lucide-react';
import {
  ASSESSMENT_MODE_META,
  EXAM_RESULT_POLICY_LABELS,
  QUESTION_TYPE_LABELS,
  buildAssessmentResultRecord,
  canResumeSession,
  createAttemptSessionId,
  evaluateAssessment,
  evaluateSingleQuestion,
  filterQuestionsForStudent,
  formatAnswerKeyDisplay,
  formatCountdown,
  formatDurationLabel,
  formatStudentAnswerDisplay,
  getModeTimerSettings,
  isAnswerProvided,
  shouldRevealAnswerKey,
  shouldRevealScore,
} from '../core/assessmentEngine';
import { getEffectiveExamPolicy } from '../core/questionBankCatalog';
import { GENERATED_ASSETS } from '../demo/assets';
import type {
  AssessmentEvaluationSummary,
  AssessmentMode,
  AssessmentQuestionRecord,
  AssessmentResultRecord,
  AssessmentSessionRecord,
  AssessmentSubmissionRecord,
  ExamPolicyConfig,
  StudentAnswerValue,
  SubjectChapter,
  SubjectData,
} from '../types/app';
import { GameButton } from '../components/ui/GameButton';
import { GameCard } from '../components/ui/GameCard';
import { GameImage } from '../components/ui/GameImage';
import { ProgressBar } from '../components/ui/ProgressBar';
import { QuestionRenderer } from '../components/quiz/QuestionRenderer';

interface QuizPageProps {
  studentId: string;
  studentName: string;
  studentGrade: number;
  studentClassCode: string;
  subjects: SubjectData[];
  subject: SubjectData;
  chapter: SubjectChapter;
  questionBank: AssessmentQuestionRecord[];
  examPolicies: Record<string, ExamPolicyConfig>;
  onSelectSubject: (subjectId: string) => void;
  onLoadSession: (sessionId: string) => Promise<AssessmentSessionRecord | null>;
  onSaveSession: (session: AssessmentSessionRecord) => Promise<void>;
  onClearSession: (sessionId: string) => Promise<void>;
  onSubmitAssessment: (params: {
    submission: AssessmentSubmissionRecord;
    resultRecord: AssessmentResultRecord;
    summary: AssessmentEvaluationSummary;
    sessionId: string;
  }) => Promise<{ ok: boolean; duplicate?: boolean; message?: string } | void>;
  onBackToSubject: () => void;
  onGoDashboard: () => void;
  onFeedbackSound: (kind: 'correct' | 'wrong' | 'victory') => void;
}

const MODE_ORDER: AssessmentMode[] = ['latihan', 'kuis', 'evaluasi', 'ujian'];

export function QuizPage({
  studentId,
  studentName,
  studentGrade,
  studentClassCode,
  subjects,
  subject,
  chapter,
  questionBank,
  examPolicies,
  onSelectSubject,
  onLoadSession,
  onSaveSession,
  onClearSession,
  onSubmitAssessment,
  onBackToSubject,
  onGoDashboard,
  onFeedbackSound,
}: QuizPageProps) {
  const [selectedMode, setSelectedMode] = useState<AssessmentMode>('latihan');
  const [stage, setStage] = useState<'lobby' | 'running' | 'result'>('lobby');
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, StudentAnswerValue>>({});
  const [checkedInPractice, setCheckedInPractice] = useState<Record<string, boolean>>({});
  const [practiceWarning, setPracticeWarning] = useState<string | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(900);
  const [startedAtMs, setStartedAtMs] = useState<number>(Date.now());
  const [savedSession, setSavedSession] = useState<AssessmentSessionRecord | null>(null);
  const [autoSaveLabel, setAutoSaveLabel] = useState<string>('Tersimpan otomatis');
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [duplicateNotice, setDuplicateNotice] = useState<string | null>(null);
  const [activeAttemptId, setActiveAttemptId] = useState<string>('');
  const [finalSummary, setFinalSummary] = useState<AssessmentEvaluationSummary | null>(null);
  const [finalSubmission, setFinalSubmission] = useState<AssessmentSubmissionRecord | null>(null);
  const [finalResultRecord, setFinalResultRecord] = useState<AssessmentResultRecord | null>(null);

  const policy = useMemo(
    () => getEffectiveExamPolicy(examPolicies, subject.id, studentGrade),
    [examPolicies, subject.id, studentGrade]
  );

  const questions = useMemo(
    () => filterQuestionsForStudent(questionBank, { subjectId: subject.id, grade: studentGrade }),
    [questionBank, subject.id, studentGrade]
  );

  const cloudCountBySubject = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const q of questionBank) {
      if (q.published && q.source === 'cloud' && q.grade === studentGrade) {
        counts[q.subjectId] = (counts[q.subjectId] ?? 0) + 1;
      }
    }
    return counts;
  }, [questionBank, studentGrade]);

  const currentSubjectCloudCount = cloudCountBySubject[subject.id] ?? 0;
  const otherSubjectsWithCloudQuestions = useMemo(
    () =>
      subjects
        .filter((s) => s.id !== subject.id && (cloudCountBySubject[s.id] ?? 0) > 0)
        .map((s) => ({ id: s.id, name: s.name, count: cloudCountBySubject[s.id] ?? 0 })),
    [subjects, subject.id, cloudCountBySubject]
  );

  const totalWeight = useMemo(
    () => questions.reduce((sum, q) => sum + Math.max(1, q.weight), 0),
    [questions]
  );

  const sessionId = useMemo(
    () => `${studentId}_${subject.id}_g${studentGrade}_${selectedMode}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120),
    [studentId, subject.id, studentGrade, selectedMode]
  );

  const modeMeta = ASSESSMENT_MODE_META[selectedMode];
  const modeTimer = useMemo(
    () => getModeTimerSettings(selectedMode, policy),
    [selectedMode, policy]
  );
  const isTimerActive = stage === 'running' && modeTimer.timerEnabled;

  // Load any resumable session whenever entering lobby or switching subject/mode
  useEffect(() => {
    if (stage !== 'lobby') return;
    let active = true;
    void onLoadSession(sessionId).then((loaded) => {
      if (!active) return;
      if (loaded && canResumeSession(loaded, policy)) {
        setSavedSession(loaded);
      } else {
        setSavedSession(null);
      }
    });
    return () => {
      active = false;
    };
  }, [stage, sessionId, policy, onLoadSession]);

  // Ref for auto-submit at timer 00:00 without stale closures
  const finalizeRef = useRef<() => Promise<void>>(async () => {});

  const finalizeAssessment = useCallback(async () => {
    if (isSubmitting || stage !== 'running' || questions.length === 0) return;
    setIsSubmitting(true);
    setShowConfirmModal(false);

    const durationSeconds = Math.max(1, Math.round((Date.now() - startedAtMs) / 1000));
    const summary = evaluateAssessment(questions, answers, selectedMode, durationSeconds);
    const resultSessionId =
      activeAttemptId ||
      createAttemptSessionId(studentId, subject.id, studentGrade, selectedMode, startedAtMs);
    const submissionId = `sub_${studentId.slice(0, 12)}_${subject.id.slice(0, 8)}_${Date.now().toString(36)}`
      .replace(/[^a-zA-Z0-9_-]/g, '_');
    const resolvedResultPolicy = modeMeta.usesResultPolicy ? policy.resultPolicy : 'score-and-review';

    const submission: AssessmentSubmissionRecord = {
      submissionId,
      studentId,
      studentName,
      classCode: studentClassCode,
      subjectId: subject.id,
      subjectName: subject.name,
      grade: studentGrade,
      chapterTitle: questions[0]?.chapterTitle || chapter.title,
      mode: selectedMode,
      resultPolicy: resolvedResultPolicy,
      totalQuestions: summary.totalQuestions,
      answeredCount: summary.answeredCount,
      correctCount: summary.correctCount,
      earnedWeight: summary.earnedWeight,
      totalWeight: summary.totalWeight,
      score: summary.score,
      xpEarned: summary.xpEarned,
      starsEarned: summary.starsEarned,
      durationSeconds,
      answers,
      needsManualReview: summary.needsManualReview,
      submittedAtMs: Date.now(),
    };

    const resultRecord = buildAssessmentResultRecord({
      sessionId: resultSessionId,
      studentId,
      studentName,
      classCode: studentClassCode,
      subjectId: subject.id,
      subjectName: subject.name,
      grade: studentGrade,
      chapterTitle: questions[0]?.chapterTitle || chapter.title,
      mode: selectedMode,
      resultPolicy: resolvedResultPolicy,
      durationSeconds,
      questions,
      answers,
      summary,
    });

    try {
      const outcome = await onSubmitAssessment({ submission, resultRecord, summary, sessionId });
      if (outcome && outcome.duplicate) {
        setDuplicateNotice(
          outcome.message || 'Sesi ujian ini sudah memiliki nilai tersimpan dan tidak dinilai ganda.'
        );
      } else {
        setDuplicateNotice(null);
      }
    } finally {
      setFinalSummary(summary);
      setFinalSubmission(submission);
      setFinalResultRecord(resultRecord);
      setSavedSession(null);
      setStage('result');
      setIsSubmitting(false);
      onFeedbackSound('victory');
    }
  }, [
    isSubmitting,
    stage,
    questions,
    startedAtMs,
    answers,
    selectedMode,
    activeAttemptId,
    studentId,
    subject.id,
    subject.name,
    studentName,
    studentClassCode,
    studentGrade,
    chapter.title,
    modeMeta.usesResultPolicy,
    policy.resultPolicy,
    onSubmitAssessment,
    sessionId,
    onFeedbackSound,
  ]);

  useEffect(() => {
    finalizeRef.current = finalizeAssessment;
  }, [finalizeAssessment]);

  // Countdown Timer Effect
  useEffect(() => {
    if (!isTimerActive) return;
    const id = window.setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          void finalizeRef.current();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [isTimerActive]);

  // Persist session helper (auto-save to localStorage + Firestore)
  const persistCurrentSession = useCallback(
    (nextAnswers: Record<string, StudentAnswerValue>, nextIndex: number, nextRemaining: number) => {
      const payload: AssessmentSessionRecord = {
        sessionId,
        studentId,
        classCode: studentClassCode,
        subjectId: subject.id,
        grade: studentGrade,
        mode: selectedMode,
        currentIndex: nextIndex,
        answers: nextAnswers,
        remainingSeconds: nextRemaining,
        allowResume: policy.allowResumeOnDisconnect,
        status: 'in_progress',
        startedAtMs,
        updatedAtMs: Date.now(),
      };
      setAutoSaveLabel('Menyimpan jawaban...');
      void onSaveSession(payload).finally(() => {
        setAutoSaveLabel('Tersimpan otomatis');
      });
    },
    [
      sessionId,
      studentId,
      studentClassCode,
      subject.id,
      studentGrade,
      selectedMode,
      policy.allowResumeOnDisconnect,
      startedAtMs,
      onSaveSession,
    ]
  );

  // Debounced periodic timer sync while running so reload keeps accurate remainingSeconds
  useEffect(() => {
    if (stage !== 'running') return;
    const timer = window.setTimeout(() => {
      persistCurrentSession(answers, currentIndex, remainingSeconds);
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [stage, answers, currentIndex, persistCurrentSession]);

  const handleStartFresh = async () => {
    if (questions.length === 0) return;
    await onClearSession(sessionId);
    const initialSec = modeTimer.timerEnabled ? modeTimer.timerMinutes * 60 : 0;
    const now = Date.now();
    const freshAttemptId = createAttemptSessionId(studentId, subject.id, studentGrade, selectedMode, now);
    setActiveAttemptId(freshAttemptId);
    setDuplicateNotice(null);
    setAnswers({});
    setCheckedInPractice({});
    setPracticeWarning(null);
    setCurrentIndex(0);
    setRemainingSeconds(initialSec);
    setStartedAtMs(now);
    setFinalSummary(null);
    setFinalSubmission(null);
    setFinalResultRecord(null);
    setSavedSession(null);
    setStage('running');

    // Immediately create initial session snapshot so resume works right away
    void onSaveSession({
      sessionId,
      studentId,
      classCode: studentClassCode,
      subjectId: subject.id,
      grade: studentGrade,
      mode: selectedMode,
      currentIndex: 0,
      answers: {},
      remainingSeconds: initialSec,
      allowResume: policy.allowResumeOnDisconnect,
      status: 'in_progress',
      startedAtMs: now,
      updatedAtMs: now,
    });
  };

  const handleResumeSaved = () => {
    if (!savedSession) return;
    const stableStart = savedSession.startedAtMs || Date.now();
    setActiveAttemptId(
      createAttemptSessionId(studentId, subject.id, studentGrade, savedSession.mode, stableStart)
    );
    setDuplicateNotice(null);
    setAnswers(savedSession.answers ?? {});
    setCheckedInPractice({});
    setPracticeWarning(null);
    setCurrentIndex(Math.min(questions.length - 1, Math.max(0, savedSession.currentIndex)));
    setRemainingSeconds(
      savedSession.remainingSeconds > 0
        ? savedSession.remainingSeconds
        : modeTimer.timerEnabled
          ? modeTimer.timerMinutes * 60
          : 0
    );
    setStartedAtMs(stableStart);
    setFinalSummary(null);
    setFinalSubmission(null);
    setFinalResultRecord(null);
    setStage('running');
  };

  const activeQuestion = questions[currentIndex];
  const answeredCount = useMemo(
    () => questions.filter((q) => isAnswerProvided(q, answers[q.questionId])).length,
    [questions, answers]
  );
  const unansweredCount = Math.max(0, questions.length - answeredCount);

  const handleAnswerChange = (nextVal: StudentAnswerValue) => {
    if (!activeQuestion) return;
    setPracticeWarning(null);
    setAnswers((prev) => {
      const updated = { ...prev, [activeQuestion.questionId]: nextVal };
      return updated;
    });
  };

  const handleCheckPracticeAnswer = () => {
    if (!activeQuestion || selectedMode !== 'latihan') return;
    const currentAns = answers[activeQuestion.questionId];
    if (!isAnswerProvided(activeQuestion, currentAns)) {
      setPracticeWarning(
        'Pilih atau isi jawabanmu terlebih dahulu sebelum diperiksa. Jawaban kosong tidak dapat dihitung benar.'
      );
      return;
    }
    setPracticeWarning(null);
    setCheckedInPractice((prev) => ({ ...prev, [activeQuestion.questionId]: true }));
    const res = evaluateSingleQuestion(activeQuestion, currentAns);
    onFeedbackSound(res.isCorrect ? 'correct' : 'wrong');
  };

  // =========================================================================
  // VIEW 1: LOBBY (MODE SELECTION, POLICY SUMMARY, RESUME BANNER)
  // =========================================================================
  if (stage === 'lobby') {
    const savedAnsweredCount = savedSession
      ? questions.filter((q) => isAnswerProvided(q, savedSession.answers?.[q.questionId])).length
      : 0;
    const distinctTypesCount = new Set(questions.map((q) => q.type)).size;

    return (
      <div className="max-w-5xl mx-auto space-y-6 animate-pop-in">
        {/* Top Back Row */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBackToSubject}
            className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-blue-700 min-h-[40px]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Kembali ke Mata Pelajaran
          </button>

          <div className="flex items-center gap-2">
            <label htmlFor="quiz-subject-picker" className="text-xs font-bold text-slate-600">
              Mata Pelajaran:
            </label>
            <select
              id="quiz-subject-picker"
              value={subject.id}
              onChange={(e) => onSelectSubject(e.target.value)}
              className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-sm font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-400"
            >
              {subjects.map((s) => {
                const uploadedCount = cloudCountBySubject[s.id] ?? 0;
                return (
                  <option key={s.id} value={s.id}>
                    {s.name}
                    {uploadedCount > 0 ? ` (${uploadedCount} soal baru)` : ''}
                  </option>
                );
              })}
            </select>
          </div>
        </div>

        {/* Hero Banner */}
        <GameCard tint="blue" padding="lg">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
            <div className="flex items-start gap-4">
              <div className="hidden sm:block h-20 w-20 rounded-2xl overflow-hidden border-3 border-white shadow-md shrink-0">
                <GameImage
                  src={GENERATED_ASSETS.avatarRobotBuddy}
                  alt="Kiki Robo pemandu ujian"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="space-y-1.5">
                <p className="text-xs font-bold uppercase tracking-wider text-blue-700">
                  Zona Latihan, Kuis, Evaluasi & Ujian · Kelas {studentGrade} SD
                </p>
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
                  {subject.name}
                </h1>
                <p className="text-sm text-slate-600 max-w-xl">
                  Tersedia <strong>{questions.length} soal</strong> ({distinctTypesCount} variasi tipe soal, total bobot{' '}
                  <strong>{totalWeight} poin</strong>)
                  {currentSubjectCloudCount > 0 && (
                    <>
                      {' '}· termasuk <strong>{currentSubjectCloudCount} soal unggahan Orang Tua</strong>
                    </>
                  )}
                  . Semua jawabanmu disimpan otomatis ke database.
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-2 shrink-0">
              <GameButton
                variant="primary"
                size="lg"
                onClick={handleStartFresh}
                disabled={questions.length === 0}
              >
                <Play className="h-5 w-5" aria-hidden="true" />
                Mulai {modeMeta.title}
              </GameButton>
            </div>
          </div>
        </GameCard>

        {currentSubjectCloudCount === 0 && otherSubjectsWithCloudQuestions.length > 0 && (
          <GameCard tint="green" padding="md" className="border border-emerald-200">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs sm:text-sm font-semibold text-emerald-900">
                Ada soal baru dari Orang Tua untuk Kelas {studentGrade} SD pada mata pelajaran lain:
              </p>
              <div className="flex flex-wrap gap-2">
                {otherSubjectsWithCloudQuestions.map((s) => (
                  <GameButton
                    key={s.id}
                    variant="success"
                    size="sm"
                    onClick={() => onSelectSubject(s.id)}
                  >
                    {s.name} ({s.count} soal)
                  </GameButton>
                ))}
              </div>
            </div>
          </GameCard>
        )}

        {/* Resume Interrupted Session Banner */}
        {savedSession && (
          <GameCard tint="yellow" padding="md" className="border-2 border-amber-300">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="font-display text-base font-bold text-amber-950 flex items-center gap-2">
                  <RotateCcw className="h-5 w-5 text-amber-700" aria-hidden="true" />
                  Sesi {ASSESSMENT_MODE_META[savedSession.mode].title} Tersimpan Ditemukan!
                </p>
                <p className="text-sm text-amber-900">
                  Progres sebelumnya aman: <strong>{savedAnsweredCount} dari {questions.length} soal</strong> sudah terjawab
                  {modeTimer.timerEnabled
                    ? ` · Sisa waktu ${formatCountdown(savedSession.remainingSeconds)}`
                    : ''}
                  . Kamu bisa langsung melanjutkan tanpa mengulang dari awal.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <GameButton variant="success" size="md" onClick={handleResumeSaved}>
                  <Play className="h-4 w-4" aria-hidden="true" />
                  Lanjutkan Pengerjaan
                </GameButton>
                <GameButton variant="secondary" size="sm" onClick={handleStartFresh}>
                  Mulai Baru
                </GameButton>
              </div>
            </div>
          </GameCard>
        )}

        {/* 4 Assessment Modes Grid */}
        <div className="space-y-3">
          <h2 className="font-display text-lg font-bold text-slate-900">
            1. Pilih Mode Pengerjaan Soal
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {MODE_ORDER.map((modeKey) => {
              const meta = ASSESSMENT_MODE_META[modeKey];
              const isSelected = selectedMode === modeKey;
              const cardTimer = getModeTimerSettings(modeKey, policy);
              const badgeText = meta.usesTimerPolicy
                ? cardTimer.timerEnabled
                  ? `Timer ${cardTimer.timerMinutes} Menit`
                  : 'Tanpa Batas Waktu'
                : meta.badge;
              return (
                <button
                  key={modeKey}
                  type="button"
                  onClick={() => setSelectedMode(modeKey)}
                  aria-pressed={isSelected}
                  className={`p-4 rounded-2xl border-2 text-left transition-all flex flex-col justify-between gap-3 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-300 ${
                    isSelected
                      ? 'bg-blue-50 border-blue-500 shadow-[0_4px_0_0_#3B82F6]'
                      : 'bg-white border-slate-200 hover:border-blue-300 shadow-[0_3px_0_0_#E2E8F0]'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display font-bold text-base text-slate-900">
                        {meta.title}
                      </span>
                      {isSelected && (
                        <CheckCircle2 className="h-5 w-5 text-blue-600 shrink-0" aria-hidden="true" />
                      )}
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">{meta.subtitle}</p>
                  </div>
                  <span className="inline-flex w-fit text-[11px] font-bold px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700">
                    {badgeText}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Teacher Policy & Integrity Rules Card */}
        <GameCard tint="white" padding="md">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
            <div className="flex items-start gap-3">
              <div className="h-10 w-10 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0">
                <Clock className="h-5 w-5 text-amber-600" aria-hidden="true" />
              </div>
              <div>
                <p className="font-display font-bold text-slate-900">Pengaturan Waktu</p>
                <p className="text-xs text-slate-600 mt-0.5">
                  {modeTimer.timerEnabled
                    ? `Timer ${modeMeta.title} aktif: ${modeTimer.timerMinutes} menit (diatur Orang Tua, otomatis terkumpul saat waktu habis).`
                    : modeMeta.usesTimerPolicy
                      ? `Timer ${modeMeta.title} dinonaktifkan oleh Orang Tua — kerjakan dengan tenang.`
                      : 'Tanpa batas waktu — kerjakan dengan tenang dan teliti.'}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="h-10 w-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
                <CloudCheck className="h-5 w-5 text-emerald-600" aria-hidden="true" />
              </div>
              <div>
                <p className="font-display font-bold text-slate-900">Simpan Otomatis &amp; Resume</p>
                <p className="text-xs text-slate-600 mt-0.5">
                  {policy.allowResumeOnDisconnect
                    ? 'Jawaban tersimpan otomatis dan dapat dilanjutkan jika koneksi terputus.'
                    : 'Simpan otomatis aktif; Orang Tua menonaktifkan lanjut ujian ulang untuk sesi ini.'}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="h-10 w-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center shrink-0">
                <ShieldCheck className="h-5 w-5 text-blue-600" aria-hidden="true" />
              </div>
              <div>
                <p className="font-display font-bold text-slate-900">Aturan Hasil & Kunci Jawaban</p>
                <p className="text-xs text-slate-600 mt-0.5">
                  {selectedMode === 'latihan'
                    ? 'Feedback & pembahasan muncul langsung setelah kamu klik Periksa Jawaban.'
                    : modeMeta.usesResultPolicy
                      ? `Kunci disembunyikan saat ujian. Setelah selesai: ${EXAM_RESULT_POLICY_LABELS[policy.resultPolicy].label}.`
                      : 'Kunci jawaban dan pembahasan dibuka otomatis setelah kuis selesai.'}
                </p>
              </div>
            </div>
          </div>
        </GameCard>
      </div>
    );
  }

  // =========================================================================
  // VIEW 2: RESULT SCREEN (HONORS TEACHER RESULT POLICY!)
  // =========================================================================
  if (stage === 'result' && finalSummary && finalSubmission) {
    const canSeeScore = shouldRevealScore({
      mode: selectedMode,
      isFinished: true,
      resultPolicy: finalSubmission.resultPolicy,
    });
    const canSeeReview = shouldRevealAnswerKey({
      mode: selectedMode,
      isFinished: true,
      resultPolicy: finalSubmission.resultPolicy,
    });

    return (
      <div className="max-w-3xl mx-auto space-y-6 py-2 animate-pop-in">
        {!canSeeScore ? (
          /* Teacher Release Policy: Score & Review Held Until Teacher Releases */
          <GameCard tint="blue" padding="lg" className="text-center space-y-5">
            <div className="mx-auto h-16 w-16 rounded-2xl bg-blue-100 border border-blue-200 flex items-center justify-center">
              <Lock className="h-8 w-8 text-blue-700" aria-hidden="true" />
            </div>
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-blue-700">
                {modeMeta.title} Selesai · {subject.name}
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
                Jawaban Ujian Berhasil Dikumpulkan!
              </h1>
              <p className="text-sm text-slate-600 max-w-lg mx-auto leading-relaxed">
                Seluruh jawabanmu ({finalSummary.answeredCount} dari {finalSummary.totalQuestions} soal terjawab) telah tersimpan aman. Sesuai pengaturan Orang Tua, nilai akhir dan pembahasan akan dibuka setelah ditinjau oleh Orang Tua.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 max-w-md mx-auto">
              <div className="rounded-2xl bg-white p-4 border border-blue-100">
                <p className="text-xs font-semibold text-slate-500">Soal Terjawab</p>
                <p className="font-mono text-2xl font-bold text-blue-700 mt-1">
                  {finalSummary.answeredCount}/{finalSummary.totalQuestions}
                </p>
              </div>
              <div className="rounded-2xl bg-white p-4 border border-blue-100">
                <p className="text-xs font-semibold text-slate-500">Status Penyimpanan</p>
                <p className="font-display text-base font-bold text-emerald-700 mt-2">
                  Tersimpan Aman
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <GameButton variant="primary" size="md" onClick={onBackToSubject}>
                Kembali ke Mata Pelajaran
              </GameButton>
              <GameButton variant="success" size="md" onClick={onGoDashboard}>
                <Trophy className="h-4 w-4" aria-hidden="true" />
                Ke Beranda Siswa
              </GameButton>
            </div>
          </GameCard>
        ) : (
          /* Score Visible (score-only OR score-and-review) */
          <GameCard tint="yellow" padding="lg" className="text-center space-y-6">
            <div className="mx-auto h-24 w-24 rounded-3xl overflow-hidden border-4 border-white shadow-xl animate-float-slow">
              <GameImage
                src={GENERATED_ASSETS.avatarRobotBuddy}
                alt="Kiki Robo merayakan penyelesaian soal"
                className="h-full w-full object-cover"
              />
            </div>

            <div className="space-y-1.5">
              <p className="text-sm font-bold text-amber-800">
                {modeMeta.title} Selesai · {subject.name} · Kelas {studentGrade}
              </p>
              <h1 className="font-display text-3xl sm:text-4xl font-bold text-slate-900">
                {finalSummary.predicate}
              </h1>
              <p className="text-sm text-slate-600">
                Terjawab <strong>{finalSummary.answeredCount}/{finalSummary.totalQuestions}</strong> soal · Benar{' '}
                <strong>{finalSummary.correctCount}</strong> · Salah{' '}
                <strong>{finalSummary.incorrectCount}</strong> · Kosong{' '}
                <strong>{finalSummary.unansweredCount}</strong>
                {finalSummary.pendingEssayCount > 0
                  ? ` · ${finalSummary.pendingEssayCount} uraian menunggu tinjauan Orang Tua`
                  : ''}
                .
              </p>
              {duplicateNotice && (
                <p
                  role="alert"
                  className="text-xs font-semibold text-amber-900 bg-amber-100 border border-amber-300 rounded-xl px-3 py-1.5 inline-block mt-1"
                >
                  {duplicateNotice}
                </p>
              )}
              {finalSummary.pendingEssayCount > 0 && (
                <p className="text-xs font-semibold text-purple-800 bg-purple-50 border border-purple-200 rounded-xl px-3 py-1.5 inline-block mt-1">
                  Jawaban uraian tidak dinilai salah otomatis — skor uraian bersifat sementara hingga ditinjau Orang Tua.
                </p>
              )}
            </div>

            {/* 3-Star Row */}
            <div
              className="flex items-center justify-center gap-3 py-1"
              aria-label={`Meraih ${finalSummary.starsEarned} dari 3 bintang`}
            >
              {[0, 1, 2].map((i) => (
                <Star
                  key={i}
                  className={`h-11 w-11 transition-transform ${
                    i < finalSummary.starsEarned
                      ? 'fill-amber-400 text-amber-500 scale-110'
                      : 'text-slate-300'
                  }`}
                  aria-hidden="true"
                />
              ))}
            </div>

            {/* Weighted Academic Score Summary (Separated from Game XP) */}
            <div className="space-y-3 text-center">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-2xl bg-white p-3.5 border border-blue-200/80">
                  <p className="text-xs font-semibold text-blue-700">Nilai Akhir</p>
                  <p className="font-mono text-2xl sm:text-3xl font-bold text-blue-700 tabular-nums mt-1">
                    {finalSummary.score}
                  </p>
                </div>
                <div className="rounded-2xl bg-white p-3.5 border border-emerald-200/80">
                  <p className="text-xs font-semibold text-emerald-700">Ketepatan</p>
                  <p className="font-mono text-2xl sm:text-3xl font-bold text-emerald-700 tabular-nums mt-1">
                    {finalSummary.accuracyPercent}%
                  </p>
                </div>
                <div className="rounded-2xl bg-white p-3.5 border border-amber-200/70">
                  <p className="text-xs font-semibold text-slate-500">Bobot Poin</p>
                  <p className="font-mono text-xl sm:text-2xl font-bold text-slate-900 tabular-nums mt-1">
                    {finalSummary.earnedWeight}/{finalSummary.totalWeight}
                  </p>
                </div>
                <div className="rounded-2xl bg-white p-3.5 border border-amber-200/70">
                  <p className="text-xs font-semibold text-slate-500">Waktu Pengerjaan</p>
                  <p className="font-mono text-base sm:text-lg font-bold text-slate-900 tabular-nums mt-2">
                    {formatDurationLabel(finalSubmission.durationSeconds)}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-center text-xs">
                <div className="rounded-xl bg-white/90 border border-slate-200 px-3 py-2">
                  <span className="font-semibold text-slate-500 block">Jumlah Soal</span>
                  <span className="font-mono text-base font-bold text-slate-900">{finalSummary.totalQuestions}</span>
                </div>
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2">
                  <span className="font-semibold text-emerald-800 block">Benar</span>
                  <span className="font-mono text-base font-bold text-emerald-700">{finalSummary.correctCount}</span>
                </div>
                <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2">
                  <span className="font-semibold text-rose-800 block">Salah</span>
                  <span className="font-mono text-base font-bold text-rose-700">{finalSummary.incorrectCount}</span>
                </div>
                <div className="rounded-xl bg-slate-100 border border-slate-200 px-3 py-2">
                  <span className="font-semibold text-slate-600 block">Kosong</span>
                  <span className="font-mono text-base font-bold text-slate-700">{finalSummary.unansweredCount}</span>
                </div>
                <div className="col-span-2 sm:col-span-1 rounded-xl bg-white/90 border border-amber-200 px-3 py-2">
                  <span className="font-semibold text-amber-800 block">Hadiah Game</span>
                  <span className="font-mono text-base font-bold text-amber-700">+{finalSummary.xpEarned} XP</span>
                </div>
              </div>

              {finalResultRecord && (
                <p className="text-[11px] font-semibold text-slate-600">
                  Status KKM ({policy.passingScore}):{' '}
                  <strong
                    className={
                      finalSummary.score >= policy.passingScore ? 'text-emerald-700' : 'text-amber-700'
                    }
                  >
                    {finalSummary.score >= policy.passingScore ? 'Tuntas' : 'Perlu Latihan'}
                  </strong>{' '}
                  · Nilai akademik dipisahkan dari XP/Level permainan.
                </p>
              )}
            </div>

            {finalSummary.subchapterScores.length > 0 && (
              <div className="text-left rounded-2xl bg-white/90 border border-amber-200/80 p-4 space-y-2.5">
                <p className="font-display text-sm font-bold text-slate-900">
                  Nilai per Submateri
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {finalSummary.subchapterScores.map((sub) => (
                    <div
                      key={`${sub.chapterTitle}-${sub.subchapterTitle}`}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 space-y-1"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[11px] font-semibold text-slate-500 truncate">
                            {sub.chapterTitle}
                          </p>
                          <p className="font-display text-xs font-bold text-slate-900 truncate">
                            {sub.subchapterTitle}
                          </p>
                        </div>
                        <span className="font-mono text-sm font-bold text-blue-700 shrink-0 tabular-nums">
                          {sub.score}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600">
                        Benar {sub.correctCount} · Salah {sub.incorrectCount} · Kosong {sub.unansweredCount}
                        {sub.pendingEssayCount > 0 ? ` · ${sub.pendingEssayCount} uraian` : ''}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {!canSeeReview && (
              <div className="rounded-2xl bg-white/90 border border-amber-200 p-3.5 text-xs font-semibold text-amber-900 flex items-center justify-center gap-2">
                <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
                Sesuai pengaturan Orang Tua, kunci jawaban dan pembahasan disembunyikan pada mode ini.
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <GameButton
                variant="secondary"
                size="md"
                onClick={() => setStage('lobby')}
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Pilih Mode Lain
              </GameButton>
              <GameButton variant="primary" size="md" onClick={onBackToSubject}>
                Kembali ke Mata Pelajaran
              </GameButton>
              <GameButton variant="success" size="md" onClick={onGoDashboard}>
                <Trophy className="h-4 w-4" aria-hidden="true" />
                Ke Beranda Siswa
              </GameButton>
            </div>
          </GameCard>
        )}

        {/* Per-Question Answer Review & Pembahasan (ONLY WHEN ALLOWED BY POLICY) */}
        {canSeeReview && (
          <GameCard tint="white" padding="lg" className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900 flex items-center gap-2">
                <Award className="h-5 w-5 text-blue-600" aria-hidden="true" />
                Pembahasan Lengkap Setiap Soal
              </h2>
              <span className="text-xs font-bold text-slate-500">
                {finalSummary.correctCount}/{finalSummary.totalQuestions} Benar
              </span>
            </div>

            <div className="space-y-3">
              {questions.map((q, idx) => {
                const res = finalSummary.results[idx];
                const stuAns = answers[q.questionId];
                return (
                  <div
                    key={q.questionId}
                    className={`rounded-2xl border p-4 space-y-2 ${
                      !res?.answered
                        ? 'bg-slate-50 border-slate-200'
                        : res.type === 'essay' && res.essayStatus === 'pending_review'
                          ? 'bg-purple-50/60 border-purple-200'
                          : res.isCorrect
                            ? 'bg-emerald-50/60 border-emerald-200'
                            : 'bg-rose-50/60 border-rose-200'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-display font-bold text-sm text-slate-900 flex items-center gap-2">
                        {!res?.answered ? (
                          <HelpCircle className="h-4 w-4 text-slate-500 shrink-0" aria-hidden="true" />
                        ) : res.type === 'essay' && res.essayStatus === 'pending_review' ? (
                          <Clock className="h-4 w-4 text-purple-600 shrink-0" aria-hidden="true" />
                        ) : res.isCorrect ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
                        ) : (
                          <XCircle className="h-4 w-4 text-rose-600 shrink-0" aria-hidden="true" />
                        )}
                        Soal {idx + 1} · {QUESTION_TYPE_LABELS[q.type]}
                      </p>
                      <span
                        className={`text-xs font-mono font-bold ${
                          res?.type === 'essay' && res.essayStatus === 'pending_review'
                            ? 'text-purple-700'
                            : 'text-slate-700'
                        }`}
                      >
                        {res?.earnedWeight ?? 0} / {q.weight} poin
                        {res?.type === 'essay' && res.essayStatus === 'pending_review'
                          ? ' (Sementara · Tinjauan Orang Tua)'
                          : ''}
                      </span>
                    </div>

                    <p className="text-sm font-semibold text-slate-900">{q.question}</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      <p className="bg-white/90 rounded-xl p-2.5 border border-slate-200/80">
                        <span className="font-bold text-slate-500 block">Jawabanmu:</span>
                        <span className="font-semibold text-slate-900">
                          {formatStudentAnswerDisplay(q, stuAns)}
                        </span>
                      </p>
                      <p className="bg-white/90 rounded-xl p-2.5 border border-emerald-200/80">
                        <span className="font-bold text-emerald-700 block">Kunci Jawaban:</span>
                        <span className="font-semibold text-slate-900">
                          {formatAnswerKeyDisplay(q)}
                        </span>
                      </p>
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed pt-1">
                      <strong>Pembahasan:</strong> {q.explanation}
                    </p>
                  </div>
                );
              })}
            </div>
          </GameCard>
        )}
      </div>
    );
  }

  // =========================================================================
  // VIEW 3: ACTIVE RUNNER (1 SOAL PER HALAMAN, NAVIGATOR, TIMER, AUTO-SAVE)
  // =========================================================================
  if (!activeQuestion) {
    return (
      <GameCard tint="white" padding="lg" className="max-w-xl mx-auto text-center space-y-4">
        <p className="font-display text-lg font-bold text-slate-900">
          Soal untuk mata pelajaran ini belum tersedia.
        </p>
        <GameButton variant="primary" onClick={() => setStage('lobby')}>
          Kembali
        </GameButton>
      </GameCard>
    );
  }

  const isCheckedCurrent = Boolean(checkedInPractice[activeQuestion.questionId]);
  const revealFeedbackNow = shouldRevealAnswerKey({
    mode: selectedMode,
    isFinished: false,
    resultPolicy: policy.resultPolicy,
    isCheckedInPractice: isCheckedCurrent,
  });
  const practiceEval = revealFeedbackNow
    ? evaluateSingleQuestion(activeQuestion, answers[activeQuestion.questionId])
    : undefined;
  const isLowTime = isTimerActive && remainingSeconds <= 60;

  return (
    <>
    <div className="max-w-4xl mx-auto space-y-4 animate-pop-in">
      {/* Top Assessment HUD */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-2xl border border-slate-200 px-4 py-3 shadow-sm">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              persistCurrentSession(answers, currentIndex, remainingSeconds);
              setStage('lobby');
            }}
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-slate-600 hover:text-blue-700 min-h-[36px]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Keluar
          </button>
          <span className="h-4 w-px bg-slate-200" aria-hidden="true" />
          <span className="font-display text-xs sm:text-sm font-bold text-blue-700">
            {modeMeta.title} · {subject.name}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs font-bold">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200">
            <CloudCheck className="h-3.5 w-3.5" aria-hidden="true" />
            {autoSaveLabel}
          </span>

          <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-mono tabular-nums">
            {answeredCount}/{questions.length} Terjawab
          </span>

          {isTimerActive && (
            <span
              data-testid="exam-countdown-timer"
              aria-live="polite"
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg font-mono text-sm tabular-nums border ${
                isLowTime
                  ? 'bg-rose-50 text-rose-700 border-rose-300 animate-pulse'
                  : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}
            >
              <Clock className="h-4 w-4" aria-hidden="true" />
              {formatCountdown(remainingSeconds)}
            </span>
          )}
        </div>
      </div>

      {/* Progress Bar */}
      <ProgressBar
        value={answeredCount}
        max={questions.length}
        theme={subject.theme}
        label={`Soal ${currentIndex + 1} dari ${questions.length} · ${answeredCount} terjawab`}
        showValue
      />

      {/* Interactive Question Number Navigator */}
      <GameCard tint="white" padding="sm">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
          <p className="text-xs font-bold text-slate-600">Navigasi Nomor Soal</p>
          <div className="flex items-center gap-3 text-[11px] font-semibold text-slate-500">
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-blue-600 inline-block" /> Aktif
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 inline-block" /> Terjawab
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-slate-300 inline-block" /> Kosong
            </span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2" role="navigation" aria-label="Navigasi nomor soal">
          {questions.map((q, idx) => {
            const isCurrent = idx === currentIndex;
            const isAnswered = isAnswerProvided(q, answers[q.questionId]);
            const isPracticeChecked = selectedMode === 'latihan' && Boolean(checkedInPractice[q.questionId]);

            let navStyle = 'bg-slate-50 text-slate-700 border-slate-200 hover:border-blue-300';
            if (isCurrent) {
              navStyle = 'bg-blue-600 text-white border-blue-700 ring-2 ring-blue-300';
            } else if (isPracticeChecked) {
              const ev = evaluateSingleQuestion(q, answers[q.questionId]);
              navStyle = ev.isCorrect
                ? 'bg-emerald-500 text-white border-emerald-600'
                : 'bg-amber-400 text-slate-900 border-amber-500';
            } else if (isAnswered) {
              navStyle = 'bg-emerald-50 text-emerald-800 border-emerald-400';
            }

            return (
              <button
                key={q.questionId}
                type="button"
                onClick={() => {
                  setPracticeWarning(null);
                  setCurrentIndex(idx);
                }}
                aria-label={`Soal nomor ${idx + 1}${isAnswered ? ', sudah terjawab' : ', belum terjawab'}`}
                aria-current={isCurrent ? 'step' : undefined}
                className={`h-10 w-10 rounded-xl border-2 font-mono text-sm font-bold flex items-center justify-center transition-all focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-300 ${navStyle}`}
              >
                {idx + 1}
              </button>
            );
          })}
        </div>
      </GameCard>

      {/* Single Question Per Page Card */}
      <GameCard tint="white" padding="lg" className="space-y-5">
        <QuestionRenderer
          question={activeQuestion}
          questionNumber={currentIndex + 1}
          answer={answers[activeQuestion.questionId]}
          onChangeAnswer={handleAnswerChange}
          disabled={selectedMode === 'latihan' && isCheckedCurrent}
          revealFeedback={revealFeedbackNow}
          evaluation={practiceEval}
        />

        {/* Practice Mode Warning for Blank Check */}
        {practiceWarning && (
          <div
            role="alert"
            className="rounded-xl bg-amber-50 border border-amber-300 px-4 py-3 text-sm font-semibold text-amber-900 flex items-center gap-2"
          >
            <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0" aria-hidden="true" />
            {practiceWarning}
          </div>
        )}

        {/* Practice Instant-Check Action */}
        {selectedMode === 'latihan' && !isCheckedCurrent && (
          <div className="pt-1">
            <GameButton variant="purple" size="md" onClick={handleCheckPracticeAnswer}>
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              Periksa Jawaban
            </GameButton>
          </div>
        )}

        {/* Security Notice during Non-Practice Modes */}
        {selectedMode !== 'latihan' && (
          <p className="text-xs font-medium text-slate-500 flex items-center gap-1.5 pt-1">
            <Lock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            Kunci jawaban dan pembahasan tidak ditampilkan selama {modeMeta.title.toLowerCase()} berlangsung.
          </p>
        )}
      </GameCard>

      {/* Footer Previous / Next / Finish Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <GameButton
          variant="secondary"
          size="md"
          disabled={currentIndex === 0}
          onClick={() => {
            setPracticeWarning(null);
            setCurrentIndex((prev) => Math.max(0, prev - 1));
          }}
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Sebelumnya
        </GameButton>

        <div className="flex flex-wrap items-center gap-2.5">
          {currentIndex + 1 < questions.length ? (
            <GameButton
              variant="primary"
              size="md"
              onClick={() => {
                setPracticeWarning(null);
                setCurrentIndex((prev) => Math.min(questions.length - 1, prev + 1));
              }}
            >
              Berikutnya
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </GameButton>
          ) : null}

          <GameButton
            variant={currentIndex + 1 === questions.length ? 'success' : 'warning'}
            size="md"
            onClick={() => setShowConfirmModal(true)}
          >
            <FileCheck2 className="h-4 w-4" aria-hidden="true" />
            Akhiri & Kumpulkan
          </GameButton>
        </div>
      </div>
    </div>

      {/* Inline Confirmation Modal Before Ending Exam/Quiz (NO window.confirm!) */}
      {showConfirmModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-submit-title"
        >
          <div className="w-full max-w-md rounded-3xl bg-white border-2 border-slate-200 shadow-2xl p-6 space-y-5 animate-pop-in">
            <div className="flex items-start gap-3.5">
              <div className="h-12 w-12 rounded-2xl bg-amber-100 border border-amber-200 flex items-center justify-center shrink-0">
                <AlertTriangle className="h-6 w-6 text-amber-700" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <h2 id="confirm-submit-title" className="font-display text-xl font-bold text-slate-900">
                  Konfirmasi Akhiri {modeMeta.title}
                </h2>
                <p className="text-sm text-slate-600">
                  Pastikan semua jawaban sudah diperiksa sebelum dikirim ke database.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-center">
              <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3">
                <p className="text-xs font-semibold text-emerald-800">Sudah Terjawab</p>
                <p className="font-mono text-2xl font-bold text-emerald-700 mt-0.5">{answeredCount}</p>
              </div>
              <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3">
                <p className="text-xs font-semibold text-rose-800">Belum Dijawab</p>
                <p className="font-mono text-2xl font-bold text-rose-700 mt-0.5">{unansweredCount}</p>
              </div>
            </div>

            {unansweredCount > 0 && (
              <p className="text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-200 rounded-xl p-3">
                Perhatian: Masih ada {unansweredCount} soal kosong. Jawaban kosong otomatis bernilai 0 poin dan tidak dihitung benar.
              </p>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
              <GameButton
                variant="secondary"
                size="md"
                onClick={() => setShowConfirmModal(false)}
                disabled={isSubmitting}
              >
                Kembali Periksa
              </GameButton>
              <GameButton
                variant="success"
                size="md"
                onClick={() => void finalizeAssessment()}
                disabled={isSubmitting}
              >
                {isSubmitting ? 'Mengumpulkan...' : 'Ya, Kumpulkan Sekarang'}
              </GameButton>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
