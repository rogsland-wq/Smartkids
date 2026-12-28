import {
  BookOpen,
  CheckCircle2,
  CheckSquare,
  HelpCircle,
  Image as ImageIcon,
  Info,
  Square,
  XCircle,
} from 'lucide-react';
import {
  DIFFICULTY_LABELS,
  QUESTION_TYPE_LABELS,
  formatAnswerKeyDisplay,
} from '../../core/assessmentEngine';
import type {
  AssessmentQuestionRecord,
  QuestionEvaluationResult,
  StudentAnswerValue,
} from '../../types/app';
import { isCloudImageReference } from '../../services/questionUploadService';
import { QuestionImagePreview } from '../banksoal/QuestionImagePreview';
import { GameImage } from '../ui/GameImage';
import { SubjectArt } from '../ui/SubjectArt';

interface QuestionRendererProps {
  question: AssessmentQuestionRecord;
  questionNumber: number;
  answer: StudentAnswerValue | undefined;
  onChangeAnswer: (next: StudentAnswerValue) => void;
  disabled?: boolean;
  revealFeedback: boolean;
  evaluation?: QuestionEvaluationResult;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

const DIFFICULTY_STYLES = {
  mudah: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  sedang: 'bg-amber-50 text-amber-800 border-amber-200',
  sulit: 'bg-rose-50 text-rose-800 border-rose-200',
} as const;

export function QuestionRenderer({
  question,
  questionNumber,
  answer,
  onChangeAnswer,
  disabled = false,
  revealFeedback,
  evaluation,
}: QuestionRendererProps) {
  const toggleComplexOption = (idx: number) => {
    if (disabled) return;
    const prev = answer?.selectedIndices ?? [];
    const exists = prev.includes(idx);
    const next = exists ? prev.filter((item) => item !== idx) : [...prev, idx].sort((a, b) => a - b);
    onChangeAnswer({ selectedIndices: next });
  };

  const handleMatchingSelect = (leftItem: string, rightValue: string) => {
    if (disabled) return;
    const prevPairs = { ...(answer?.matchingPairs ?? {}) };
    if (!rightValue) {
      delete prevPairs[leftItem];
    } else {
      prevPairs[leftItem] = rightValue;
    }
    onChangeAnswer({ matchingPairs: prevPairs });
  };

  const hasImage = Boolean(question.imageKey && question.imageKey.trim().length > 0);
  const isCloudImage = hasImage && isCloudImageReference(question.imageKey);

  return (
    <div className="space-y-5">
      {/* Question Header Metadata */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
        <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
          <span className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-800 border border-blue-200">
            Soal #{questionNumber} · {QUESTION_TYPE_LABELS[question.type]}
          </span>
          <span className={`px-2.5 py-1 rounded-lg border ${DIFFICULTY_STYLES[question.difficulty]}`}>
            {DIFFICULTY_LABELS[question.difficulty]}
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 font-mono tabular-nums">
            Bobot {question.weight} poin
          </span>
        </div>
        <p className="text-xs font-semibold text-slate-500">
          {question.chapterTitle} · {question.subchapterTitle}
        </p>
      </div>

      {/* Optional Story Context for Soal Cerita */}
      {question.storyContext && question.storyContext.trim().length > 0 && (
        <div className="rounded-2xl bg-amber-50/80 border border-amber-200 p-4 sm:p-5 space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider text-amber-800 flex items-center gap-1.5">
            <BookOpen className="h-4 w-4" aria-hidden="true" />
            Bacalah Cerita Berikut dengan Saksama
          </p>
          <p className="text-sm sm:text-base text-slate-800 leading-relaxed font-medium">
            {question.storyContext}
          </p>
        </div>
      )}

      {/* Optional Illustration / Image for Soal Berbasis Gambar */}
      {hasImage && (
        <div className="rounded-2xl overflow-hidden border-2 border-slate-200 bg-slate-50 max-w-xl mx-auto">
          <div className="px-3.5 py-2 bg-slate-100/90 border-b border-slate-200 flex items-center gap-2 text-xs font-bold text-slate-600">
            <ImageIcon className="h-4 w-4 text-blue-600" aria-hidden="true" />
            Amati Gambar Soal
          </div>
          {isCloudImage ? (
            question.imageKey.startsWith('https://') ? (
              <GameImage
                src={question.imageKey}
                alt={`Gambar soal nomor ${questionNumber}`}
                className="w-full max-h-72 object-contain bg-white"
              />
            ) : (
              <QuestionImagePreview
                imageKey={question.imageKey}
                alt={`Gambar soal nomor ${questionNumber}`}
                className="w-full max-h-72 object-contain bg-white"
              />
            )
          ) : (
            <SubjectArt
              subjectId={question.imageKey}
              title={`Ilustrasi Soal ${questionNumber}`}
              className="w-full h-52 sm:h-64"
            />
          )}
        </div>
      )}

      {/* Main Question Prompt */}
      <div className="space-y-1.5">
        <h2 className="font-display text-lg sm:text-2xl font-bold text-slate-900 leading-snug">
          {question.question}
        </h2>
        {question.type === 'complex-multiple-choice' && (
          <p className="text-xs sm:text-sm font-semibold text-blue-700">
            Pilih lebih dari satu jawaban yang benar (bisa dicentang beberapa pilihan).
          </p>
        )}
        {question.type === 'matching' && (
          <p className="text-xs sm:text-sm font-semibold text-blue-700">
            Pilih pasangan yang tepat untuk setiap pernyataan di sebelah kiri.
          </p>
        )}
      </div>

      {/* ================================================================= */}
      {/* TYPE 1, 7, 8: MULTIPLE CHOICE / IMAGE-BASED / STORY-PROBLEM       */}
      {/* ================================================================= */}
      {(question.type === 'multiple-choice' ||
        question.type === 'image-based' ||
        question.type === 'story-problem') && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5" role="radiogroup" aria-label="Pilihan jawaban">
          {question.options.map((opt, idx) => {
            const isPicked = answer?.selectedIndex === idx;
            const isCorrectOpt = revealFeedback && question.answerKey.correctIndex === idx;
            const isWrongPicked = revealFeedback && isPicked && !isCorrectOpt;

            let style =
              'bg-slate-50 border-slate-200 text-slate-800 hover:bg-blue-50 hover:border-blue-300 shadow-[0_3px_0_0_#CBD5E1]';
            if (isCorrectOpt) {
              style = 'bg-emerald-50 border-emerald-500 text-emerald-950 shadow-[0_3px_0_0_#10B981]';
            } else if (isWrongPicked) {
              style = 'bg-rose-50 border-rose-400 text-rose-950 shadow-[0_3px_0_0_#FB7185]';
            } else if (isPicked) {
              style = 'bg-blue-50 border-blue-500 text-blue-950 shadow-[0_3px_0_0_#3B82F6]';
            }

            return (
              <button
                key={`${question.questionId}_opt_${idx}`}
                type="button"
                role="radio"
                aria-checked={isPicked}
                disabled={disabled}
                onClick={() => onChangeAnswer({ selectedIndex: idx })}
                className={`min-h-[60px] p-4 rounded-2xl border-2 text-left flex items-center gap-3.5 transition-all focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-300 disabled:cursor-default ${style}`}
              >
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border font-display font-bold text-sm ${
                    isPicked
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-white text-slate-800 border-slate-200'
                  }`}
                >
                  {OPTION_LETTERS[idx] ?? idx + 1}
                </span>
                <span className="font-display font-semibold text-base flex-1">{opt}</span>
                {isCorrectOpt && <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" aria-hidden="true" />}
                {isWrongPicked && <XCircle className="h-5 w-5 text-rose-600 shrink-0" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      )}

      {/* ================================================================= */}
      {/* TYPE 2: COMPLEX MULTIPLE CHOICE (MULTI-SELECT)                    */}
      {/* ================================================================= */}
      {question.type === 'complex-multiple-choice' && (
        <div className="space-y-3" role="group" aria-label="Pilihan ganda kompleks">
          {question.options.map((opt, idx) => {
            const isChecked = (answer?.selectedIndices ?? []).includes(idx);
            const isExpected =
              revealFeedback && (question.answerKey.correctIndices ?? []).includes(idx);
            const isWrongChecked = revealFeedback && isChecked && !isExpected;

            let style =
              'bg-slate-50 border-slate-200 text-slate-800 hover:bg-blue-50 hover:border-blue-300';
            if (isExpected) {
              style = 'bg-emerald-50 border-emerald-500 text-emerald-950';
            } else if (isWrongChecked) {
              style = 'bg-rose-50 border-rose-400 text-rose-950';
            } else if (isChecked) {
              style = 'bg-blue-50 border-blue-500 text-blue-950';
            }

            return (
              <button
                key={`${question.questionId}_cmc_${idx}`}
                type="button"
                role="checkbox"
                aria-checked={isChecked}
                disabled={disabled}
                onClick={() => toggleComplexOption(idx)}
                className={`w-full min-h-[56px] p-4 rounded-2xl border-2 text-left flex items-center gap-3.5 transition-all focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-300 ${style}`}
              >
                {isChecked ? (
                  <CheckSquare className="h-6 w-6 text-blue-600 shrink-0" aria-hidden="true" />
                ) : (
                  <Square className="h-6 w-6 text-slate-400 shrink-0" aria-hidden="true" />
                )}
                <span className="font-display font-semibold text-base flex-1">
                  <span className="font-bold mr-2">{OPTION_LETTERS[idx] ?? idx + 1}.</span>
                  {opt}
                </span>
                {isExpected && <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" aria-hidden="true" />}
                {isWrongChecked && <XCircle className="h-5 w-5 text-rose-600 shrink-0" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      )}

      {/* ================================================================= */}
      {/* TYPE 3: TRUE / FALSE (BENAR ATAU SALAH)                           */}
      {/* ================================================================= */}
      {question.type === 'true-false' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4" role="radiogroup" aria-label="Pilih Benar atau Salah">
          {[
            { value: true, label: 'Benar', desc: 'Pernyataan di atas sesuai / tepat' },
            { value: false, label: 'Salah', desc: 'Pernyataan di atas tidak sesuai' },
          ].map((item) => {
            const isPicked = answer?.booleanValue === item.value;
            const isCorrectChoice = revealFeedback && question.answerKey.correctBoolean === item.value;
            const isWrongPicked = revealFeedback && isPicked && !isCorrectChoice;

            let style =
              'bg-slate-50 border-slate-200 text-slate-800 hover:bg-blue-50 hover:border-blue-300 shadow-[0_3px_0_0_#CBD5E1]';
            if (isCorrectChoice) {
              style = 'bg-emerald-50 border-emerald-500 text-emerald-950 shadow-[0_3px_0_0_#10B981]';
            } else if (isWrongPicked) {
              style = 'bg-rose-50 border-rose-400 text-rose-950 shadow-[0_3px_0_0_#FB7185]';
            } else if (isPicked) {
              style = 'bg-blue-50 border-blue-500 text-blue-950 shadow-[0_3px_0_0_#3B82F6]';
            }

            return (
              <button
                key={item.label}
                type="button"
                role="radio"
                aria-checked={isPicked}
                disabled={disabled}
                onClick={() => onChangeAnswer({ booleanValue: item.value })}
                className={`min-h-[76px] p-5 rounded-2xl border-2 text-left flex items-center justify-between gap-3 transition-all focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-300 ${style}`}
              >
                <div>
                  <p className="font-display text-lg font-bold">{item.label}</p>
                  <p className="text-xs text-slate-600 mt-0.5">{item.desc}</p>
                </div>
                {item.value ? (
                  <CheckCircle2
                    className={`h-7 w-7 shrink-0 ${isPicked ? 'text-blue-600' : 'text-emerald-500'}`}
                    aria-hidden="true"
                  />
                ) : (
                  <XCircle
                    className={`h-7 w-7 shrink-0 ${isPicked ? 'text-blue-600' : 'text-rose-400'}`}
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* ================================================================= */}
      {/* TYPE 4: SHORT ANSWER (ISIAN SINGKAT)                              */}
      {/* ================================================================= */}
      {question.type === 'short-answer' && (
        <div className="space-y-2">
          <label
            htmlFor={`short-answer-${question.questionId}`}
            className="block text-sm font-bold text-slate-700"
          >
            Ketik jawaban singkatmu di sini:
          </label>
          <input
            id={`short-answer-${question.questionId}`}
            type="text"
            value={answer?.textValue ?? ''}
            disabled={disabled}
            onChange={(e) => onChangeAnswer({ textValue: e.target.value })}
            placeholder="Tulis angka atau kata jawabanmu..."
            maxLength={120}
            className="w-full min-h-[52px] px-4 py-3 rounded-2xl border-2 border-slate-200 bg-white text-slate-900 font-display font-semibold text-base focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-200/70 disabled:bg-slate-50"
          />
          <p className="text-xs text-slate-500">
            Huruf besar atau kecil tidak memengaruhi penilaian.
          </p>
        </div>
      )}

      {/* ================================================================= */}
      {/* TYPE 5: MATCHING (MENJODOHKAN)                                    */}
      {/* ================================================================= */}
      {question.type === 'matching' && (
        <div className="space-y-3">
          {question.matchingLeft.map((leftItem, idx) => {
            const currentVal = answer?.matchingPairs?.[leftItem] ?? '';
            const expectedVal = question.answerKey.matchingMap?.[leftItem];
            const isMatchedCorrect =
              revealFeedback &&
              Boolean(expectedVal) &&
              currentVal.trim().toLowerCase() === expectedVal?.trim().toLowerCase();

            return (
              <div
                key={`${question.questionId}_match_${idx}`}
                className={`rounded-2xl border-2 p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  revealFeedback
                    ? isMatchedCorrect
                      ? 'bg-emerald-50 border-emerald-400'
                      : 'bg-rose-50 border-rose-300'
                    : currentVal
                      ? 'bg-blue-50/70 border-blue-300'
                      : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white border border-slate-200 font-display font-bold text-sm text-slate-700">
                    {idx + 1}
                  </span>
                  <span className="font-display font-bold text-base text-slate-900">{leftItem}</span>
                </div>

                <div className="sm:w-64">
                  <label htmlFor={`match-${question.questionId}-${idx}`} className="sr-only">
                    Pasangan untuk {leftItem}
                  </label>
                  <select
                    id={`match-${question.questionId}-${idx}`}
                    value={currentVal}
                    disabled={disabled}
                    onChange={(e) => handleMatchingSelect(leftItem, e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border-2 border-slate-200 bg-white text-slate-900 font-semibold text-sm focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-200/70 disabled:bg-slate-100"
                  >
                    <option value="">-- Pilih pasangan --</option>
                    {question.matchingRight.map((rightOpt) => (
                      <option key={rightOpt} value={rightOpt}>
                        {rightOpt}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ================================================================= */}
      {/* TYPE 6: ESSAY (URAIAN)                                            */}
      {/* ================================================================= */}
      {question.type === 'essay' && (
        <div className="space-y-2">
          <label
            htmlFor={`essay-${question.questionId}`}
            className="block text-sm font-bold text-slate-700"
          >
            Tuliskan penjelasanmu secara lengkap dan rapi:
          </label>
          <textarea
            id={`essay-${question.questionId}`}
            rows={4}
            value={answer?.essayText ?? ''}
            disabled={disabled}
            onChange={(e) => onChangeAnswer({ essayText: e.target.value })}
            placeholder="Jelaskan jawabanmu dengan kalimat yang jelas..."
            maxLength={800}
            className="w-full p-4 rounded-2xl border-2 border-slate-200 bg-white text-slate-900 text-sm sm:text-base leading-relaxed focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-200/70 disabled:bg-slate-50"
          />
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Jawaban uraian dinilai otomatis sementara dan dapat ditinjau guru.</span>
            <span className="font-mono tabular-nums">{(answer?.essayText ?? '').length}/800</span>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* FEEDBACK & PEMBAHASAN (STRICTLY ONLY WHEN revealFeedback === true) */}
      {/* ================================================================= */}
      {revealFeedback && evaluation && (
        <div
          role="status"
          className={`rounded-2xl p-4 sm:p-5 border space-y-2.5 ${
            evaluation.isCorrect
              ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
              : 'bg-amber-50 border-amber-200 text-amber-950'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-display text-base font-bold flex items-center gap-2">
              {evaluation.isCorrect ? (
                <>
                  <CheckCircle2 className="h-5 w-5 text-emerald-600" aria-hidden="true" />
                  {evaluation.feedbackLabel}
                </>
              ) : (
                <>
                  <HelpCircle className="h-5 w-5 text-amber-700" aria-hidden="true" />
                  {evaluation.feedbackLabel}
                </>
              )}
            </p>
            <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-lg bg-white/80 border border-current/15">
              +{evaluation.earnedWeight} / {evaluation.maxWeight} poin
            </span>
          </div>

          <div className="text-sm space-y-1.5">
            <p className="font-semibold">
              Kunci Jawaban:{' '}
              <span className="font-bold text-slate-900">{formatAnswerKeyDisplay(question)}</span>
            </p>
            <p className="leading-relaxed flex items-start gap-2">
              <Info className="h-4 w-4 shrink-0 mt-0.5 text-blue-600" aria-hidden="true" />
              <span>
                <strong>Pembahasan:</strong> {question.explanation}
              </span>
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
